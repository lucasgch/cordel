const DB_NAME = "cordel-studio-db";
const DB_VERSION = 1;
const STORE_DRAFT = "draft";
const STORE_COVERS = "covers";

let dbPromise = null;

function abrirBanco() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DRAFT)) {
        db.createObjectStore(STORE_DRAFT, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_COVERS)) {
        db.createObjectStore(STORE_COVERS, { keyPath: "path" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Erro ao abrir IndexedDB."));
  });
  return dbPromise;
}

function executarTransacao(storeName, mode, operacao) {
  return abrirBanco().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let resultadoReq;
        const req = operacao(store);
        req.onsuccess = () => {
          resultadoReq = req.result;
          if (mode === "readonly") resolve(resultadoReq);
        };
        req.onerror = () => reject(req.error);
        if (mode !== "readonly") {
          tx.oncomplete = () => resolve(resultadoReq);
          tx.onerror = () => reject(tx.error || req.error);
          tx.onabort = () => reject(tx.error || new Error("Transação IndexedDB abortada."));
        }
      })
  );
}

export async function carregarRascunho() {
  const registro = await executarTransacao(STORE_DRAFT, "readonly", (s) => s.get("current"));
  return registro || null;
}

export async function salvarRascunho(catalogo, { dirty = true } = {}) {
  const registro = {
    key: "current",
    catalog: catalogo,
    dirty,
    updatedAt: new Date().toISOString(),
  };
  await executarTransacao(STORE_DRAFT, "readwrite", (s) => s.put(registro));
  return registro;
}

export async function limparRascunho() {
  await executarTransacao(STORE_DRAFT, "readwrite", (s) => s.delete("current"));
}

export async function salvarCapaLocal(path, blob, meta = {}) {
  const registro = {
    path,
    blob,
    mimeType: blob.type || "image/webp",
    size: blob.size,
    width: meta.width || null,
    height: meta.height || null,
    updatedAt: new Date().toISOString(),
  };
  await executarTransacao(STORE_COVERS, "readwrite", (s) => s.put(registro));
  return registro;
}

export async function listarCapasLocais() {
  const registros = await executarTransacao(STORE_COVERS, "readonly", (s) => s.getAll());
  return Array.isArray(registros) ? registros : [];
}

export async function obterCapaLocal(path) {
  const registro = await executarTransacao(STORE_COVERS, "readonly", (s) => s.get(path));
  return registro || null;
}

export async function removerCapaLocal(path) {
  await executarTransacao(STORE_COVERS, "readwrite", (s) => s.delete(path));
}

export async function limparCapasLocais() {
  await executarTransacao(STORE_COVERS, "readwrite", (s) => s.clear());
}
