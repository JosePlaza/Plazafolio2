// Lee un archivo de Portfolio Performance (.portfolio) y lo devuelve como objetos planos.
// Formatos: binario comprimido (zip con data.portfolio, cabecera PPPBV1 + protobuf). El XML y el cifrado AES no se admiten.
import protobuf from 'protobufjs'
import { unzipSync } from 'fflate'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const PROTO = path.join(path.dirname(fileURLToPath(import.meta.url)), 'client.proto')
let PClient
function schema() {
  if (!PClient) PClient = protobuf.loadSync(PROTO).lookupType('name.abuchen.portfolio.PClient')
  return PClient
}

const HEADER = 'PPPBV1'
const startsWith = (buf, s) => Buffer.from(buf.subarray(0, s.length)).toString('latin1') === s

export function unpack(buffer) {
  const buf = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  let data = buf
  if (startsWith(buf, 'PK')) {
    const files = unzipSync(buf)
    const name = Object.keys(files).find((n) => n.endsWith('data.portfolio')) ?? Object.keys(files)[0]
    data = files[name]
  }
  if (startsWith(data, '<?xml') || startsWith(data, '<client')) {
    throw new Error('El archivo está en formato XML. Guárdalo en Portfolio Performance como «XML comprimido» o binario.')
  }
  if (!startsWith(data, HEADER)) {
    throw new Error('No se reconoce el archivo: puede estar cifrado con contraseña (AES). Guárdalo sin contraseña.')
  }
  return data.subarray(HEADER.length)
}

export function decodePortfolio(buffer) {
  const msg = schema().decode(unpack(buffer))
  return schema().toObject(msg, { longs: Number, enums: String, defaults: true, arrays: true })
}
