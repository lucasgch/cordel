/**
 * Gerador minimalista de arquivos .zip em JavaScript puro (zero dependências).
 * Implementa o formato PKZIP padrão (método Store / 0, CRC-32 IEEE e flag UTF-8 bit 11).
 */

const TABELA_CRC32 = (() => {
  const tabela = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tabela[i] = c >>> 0;
  }
  return tabela;
})();

function calcularCrc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = TABELA_CRC32[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dataParaDos(data = new Date()) {
  const ano = Math.max(1980, data.getFullYear()) - 1980;
  const mes = data.getMonth() + 1;
  const dia = data.getDate();
  const hora = data.getHours();
  const min = data.getMinutes();
  const seg = Math.floor(data.getSeconds() / 2);

  const dosTime = (hora << 11) | (min << 5) | seg;
  const dosDate = (ano << 9) | (mes << 5) | dia;
  return { dosTime, dosDate };
}

const encoder = new TextEncoder();

async function paraUint8Array(conteudo) {
  if (conteudo instanceof Uint8Array) return conteudo;
  if (typeof conteudo === "string") return encoder.encode(conteudo);
  if (conteudo instanceof ArrayBuffer) return new Uint8Array(conteudo);
  if (typeof Blob !== "undefined" && conteudo instanceof Blob) {
    return new Uint8Array(await conteudo.arrayBuffer());
  }
  throw new Error("Tipo de conteúdo não suportado para empacotamento ZIP.");
}

function normalizarCaminhoZipSeguro(caminho) {
  const bruto = String(caminho ?? "");
  if (!bruto || /[\u0000-\u001f\u007f:]/.test(bruto)) {
    throw new Error(`Caminho inválido para entrada ZIP: "${bruto}".`);
  }
  const normalizado = bruto.replace(/\\/g, "/").replace(/^\/+/, "");
  const segmentos = normalizado.split("/");
  if (
    !normalizado ||
    segmentos.some((seg) => !seg || seg === "." || seg === "..")
  ) {
    throw new Error(`Caminho inseguro (Zip Slip) bloqueado no ZIP: "${bruto}".`);
  }
  return normalizado;
}

/**
 * Cria um arquivo ZIP em memória a partir de uma lista de entradas `{ path, data }`.
 * @param {Array<{ path: string, data: string | Uint8Array | Blob }>} entradas
 * @returns {Promise<Uint8Array>}
 */
export async function criarZipBytes(entradas) {
  if (!Array.isArray(entradas) || entradas.length > 0xffff) {
    throw new Error("Quantidade de entradas ZIP inválida ou excede o limite PKZIP.");
  }

  const partes = [];
  const diretorioCentral = [];
  let offset = 0;
  const { dosTime, dosDate } = dataParaDos(new Date());

  for (const entrada of entradas) {
    const caminhoLimpo = normalizarCaminhoZipSeguro(entrada?.path);
    const nomeBytes = encoder.encode(caminhoLimpo);
    if (nomeBytes.length > 0xffff) {
      throw new Error(`Nome de arquivo muito longo para o formato ZIP: "${caminhoLimpo}".`);
    }
    const dadosBytes = await paraUint8Array(entrada.data);
    const crc = calcularCrc32(dadosBytes);
    const tamanho = dadosBytes.length;

    // Cabeçalho local (30 bytes + nome)
    const cabecalhoLocal = new Uint8Array(30 + nomeBytes.length);
    const viewLocal = new DataView(cabecalhoLocal.buffer);
    viewLocal.setUint32(0, 0x04034b50, true); // Assinatura local file header
    viewLocal.setUint16(4, 20, true);         // Versão necessária (2.0)
    viewLocal.setUint16(6, 0x0800, true);     // Flag UTF-8 (bit 11)
    viewLocal.setUint16(8, 0, true);          // Método: Store (sem compressão)
    viewLocal.setUint16(10, dosTime, true);
    viewLocal.setUint16(12, dosDate, true);
    viewLocal.setUint32(14, crc, true);
    viewLocal.setUint32(18, tamanho, true);   // Tamanho comprimido
    viewLocal.setUint32(22, tamanho, true);   // Tamanho original
    viewLocal.setUint16(26, nomeBytes.length, true);
    viewLocal.setUint16(28, 0, true);         // Extra field length
    cabecalhoLocal.set(nomeBytes, 30);

    partes.push(cabecalhoLocal, dadosBytes);

    // Entrada do diretório central (46 bytes + nome)
    const cabecalhoCentral = new Uint8Array(46 + nomeBytes.length);
    const viewCentral = new DataView(cabecalhoCentral.buffer);
    viewCentral.setUint32(0, 0x02014b50, true); // Assinatura central directory
    viewCentral.setUint16(4, 20, true);         // Version made by
    viewCentral.setUint16(6, 20, true);         // Version needed
    viewCentral.setUint16(8, 0x0800, true);     // Flag UTF-8
    viewCentral.setUint16(10, 0, true);         // Método Store
    viewCentral.setUint16(12, dosTime, true);
    viewCentral.setUint16(14, dosDate, true);
    viewCentral.setUint32(16, crc, true);
    viewCentral.setUint32(20, tamanho, true);
    viewCentral.setUint32(24, tamanho, true);
    viewCentral.setUint16(28, nomeBytes.length, true);
    viewCentral.setUint16(30, 0, true);         // Extra length
    viewCentral.setUint16(32, 0, true);         // Comment length
    viewCentral.setUint16(34, 0, true);         // Disk number start
    viewCentral.setUint16(36, 0, true);         // Internal attrs
    viewCentral.setUint32(38, 0, true);         // External attrs
    viewCentral.setUint32(42, offset, true);    // Offset do local header
    cabecalhoCentral.set(nomeBytes, 46);

    diretorioCentral.push(cabecalhoCentral);
    offset += cabecalhoLocal.length + dadosBytes.length;
  }

  const inicioCentral = offset;
  let tamanhoCentral = 0;
  for (const c of diretorioCentral) {
    partes.push(c);
    tamanhoCentral += c.length;
  }

  // End of Central Directory (22 bytes)
  const eocd = new Uint8Array(22);
  const viewEocd = new DataView(eocd.buffer);
  viewEocd.setUint32(0, 0x06054b50, true);
  viewEocd.setUint16(4, 0, true);
  viewEocd.setUint16(6, 0, true);
  viewEocd.setUint16(8, entradas.length, true);
  viewEocd.setUint16(10, entradas.length, true);
  viewEocd.setUint32(12, tamanhoCentral, true);
  viewEocd.setUint32(16, inicioCentral, true);
  viewEocd.setUint16(20, 0, true);
  partes.push(eocd);

  const totalBytes = inicioCentral + tamanhoCentral + eocd.length;
  const resultado = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const parte of partes) {
    resultado.set(parte, cursor);
    cursor += parte.length;
  }
  return resultado;
}

export async function criarZipBlob(entradas) {
  const bytes = await criarZipBytes(entradas);
  return new Blob([bytes], { type: "application/zip" });
}
