import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { crc32 } from "node:zlib";

import { criarZipBlob, criarZipBytes } from "../js/lib/zip.js";

const decoder = new TextDecoder();

/**
 * Lê e valida estruturalmente um arquivo PKZIP (Store / método 0),
 * verificando assinaturas, offsets, diretório central, EOCD e CRC-32 IEEE.
 */
function lerEValidarZip(bytes) {
  assert.ok(bytes instanceof Uint8Array);
  assert.ok(bytes.length >= 22, "ZIP precisa conter ao menos o EOCD de 22 bytes");

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Localiza EOCD (sem comentário de ZIP, fica nos últimos 22 bytes)
  const eocdOffset = bytes.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50, "Assinatura EOCD inválida");

  const totalEntradasDisco = view.getUint16(eocdOffset + 8, true);
  const totalEntradas = view.getUint16(eocdOffset + 10, true);
  const tamanhoCentral = view.getUint32(eocdOffset + 12, true);
  const inicioCentral = view.getUint32(eocdOffset + 16, true);

  assert.equal(totalEntradasDisco, totalEntradas);
  assert.equal(inicioCentral + tamanhoCentral, eocdOffset, "Tamanho/offset do Central Directory inconsistente");

  const entradas = [];
  let cursorCentral = inicioCentral;

  for (let i = 0; i < totalEntradas; i += 1) {
    assert.equal(view.getUint32(cursorCentral, true), 0x02014b50, "Assinatura Central Directory inválida");
    const flagsCentral = view.getUint16(cursorCentral + 8, true);
    const metodoCentral = view.getUint16(cursorCentral + 10, true);
    const crcCentral = view.getUint32(cursorCentral + 16, true);
    const tamCompCentral = view.getUint32(cursorCentral + 20, true);
    const tamOrigCentral = view.getUint32(cursorCentral + 24, true);
    const nomeLenCentral = view.getUint16(cursorCentral + 28, true);
    const extraLenCentral = view.getUint16(cursorCentral + 30, true);
    const commentLenCentral = view.getUint16(cursorCentral + 32, true);
    const localOffset = view.getUint32(cursorCentral + 42, true);

    assert.equal(flagsCentral & 0x0800, 0x0800, "Flag UTF-8 (bit 11) deve estar ativa no Central Directory");
    assert.equal(metodoCentral, 0, "Método deve ser Store (0)");
    assert.equal(tamCompCentral, tamOrigCentral);

    const nomeCentral = decoder.decode(
      bytes.subarray(cursorCentral + 46, cursorCentral + 46 + nomeLenCentral)
    );

    // Valida Local File Header correspondente
    assert.equal(view.getUint32(localOffset, true), 0x04034b50, "Assinatura Local File Header inválida");
    const flagsLocal = view.getUint16(localOffset + 6, true);
    const metodoLocal = view.getUint16(localOffset + 8, true);
    const crcLocal = view.getUint32(localOffset + 14, true);
    const tamCompLocal = view.getUint32(localOffset + 18, true);
    const tamOrigLocal = view.getUint32(localOffset + 22, true);
    const nomeLenLocal = view.getUint16(localOffset + 26, true);
    const extraLenLocal = view.getUint16(localOffset + 28, true);

    assert.equal(flagsLocal & 0x0800, 0x0800, "Flag UTF-8 (bit 11) deve estar ativa no Local Header");
    assert.equal(metodoLocal, 0);
    assert.equal(crcLocal, crcCentral, `CRC-32 divergente entre Local e Central para ${nomeCentral}`);
    assert.equal(tamCompLocal, tamOrigCentral);
    assert.equal(tamOrigLocal, tamOrigCentral);

    const nomeLocal = decoder.decode(bytes.subarray(localOffset + 30, localOffset + 30 + nomeLenLocal));
    assert.equal(nomeLocal, nomeCentral);

    const dadosInicio = localOffset + 30 + nomeLenLocal + extraLenLocal;
    const dados = bytes.subarray(dadosInicio, dadosInicio + tamOrigLocal);

    // Valida integridade CRC-32 IEEE usando implementação nativa do Node (zlib.crc32)
    const crcEsperado = crc32(dados) >>> 0;
    assert.equal(crcLocal, crcEsperado, `CRC-32 inválido para "${nomeCentral}"`);

    entradas.push({ path: nomeCentral, data: dados, crc: crcLocal });
    cursorCentral += 46 + nomeLenCentral + extraLenCentral + commentLenCentral;
  }

  assert.equal(cursorCentral, eocdOffset, "Cursor final do Central Directory deve coincidir com EOCD");
  return entradas;
}

describe("zip.js — geração de arquivos PKZIP válidos com integridade CRC-32", () => {
  it("empacota strings UTF-8, Uint8Array, ArrayBuffer, Blob e arquivo vazio com CRC-32 IEEE válido", async () => {
    const binario = new Uint8Array([0x00, 0x01, 0x7f, 0x80, 0xfe, 0xff]);
    const arrayBuf = new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer;
    const blob = new Blob(["conteúdo via blob 📚"], { type: "text/plain" });

    const zipBytes = await criarZipBytes([
      { path: "check-crc.txt", data: "123456789" },
      { path: "/data\\catálogo-açúcar.json", data: '{"nome":"Cordel 📚"}' },
      { path: "capas/capa.bin", data: binario },
      { path: "capas/header.png", data: arrayBuf },
      { path: "notas/blob.txt", data: blob },
      { path: "vazio.txt", data: "" },
    ]);

    const entradas = lerEValidarZip(zipBytes);
    assert.equal(entradas.length, 6);

    // Valor padrão IEEE CRC-32 para "123456789" é 0xcbf43926
    assert.equal(entradas[0].path, "check-crc.txt");
    assert.equal(entradas[0].crc, 0xcbf43926);
    assert.equal(decoder.decode(entradas[0].data), "123456789");

    // Normalização de separadores e suporte UTF-8 no nome e conteúdo
    assert.equal(entradas[1].path, "data/catálogo-açúcar.json");
    assert.equal(decoder.decode(entradas[1].data), '{"nome":"Cordel 📚"}');

    assert.deepEqual([...entradas[2].data], [...binario]);
    assert.deepEqual([...entradas[3].data], [0x89, 0x50, 0x4e, 0x47]);
    assert.equal(decoder.decode(entradas[4].data), "conteúdo via blob 📚");
    assert.equal(entradas[5].data.length, 0);
    assert.equal(entradas[5].crc, 0x00000000);
  });

  it("criarZipBlob retorna Blob application/zip válido e rejeita tipo não suportado", async () => {
    const blobZip = await criarZipBlob([{ path: "feed.xml", data: "<feed/>" }]);
    assert.equal(blobZip.type, "application/zip");
    const bytes = new Uint8Array(await blobZip.arrayBuffer());
    const entradas = lerEValidarZip(bytes);
    assert.equal(entradas.length, 1);
    assert.equal(decoder.decode(entradas[0].data), "<feed/>");

    await assert.rejects(
      () => criarZipBytes([{ path: "invalido.txt", data: 12345 }]),
      /não suportado/i
    );
  });

  it("bloqueia caminhos inseguros (Zip Slip / traversal / drive / caracteres de controle)", async () => {
    const caminhosInseguros = [
      "",
      ".",
      "..",
      "../evil.txt",
      "capas/../../index.html",
      "\\..\\..\\evil.txt",
      "C:\\Windows\\evil.txt",
      "C:/evil.txt",
      "capas/a\x00b.txt",
      "capas//dupla.txt",
    ];
    for (const path of caminhosInseguros) {
      await assert.rejects(
        () => criarZipBytes([{ path, data: "x" }]),
        /inválido|Zip Slip/i,
        `Deveria rejeitar caminho ZIP inseguro: ${JSON.stringify(path)}`
      );
    }
  });
});
