/** Archive ZIP d'un seul fichier, sans compression. */
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c ^= data[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

export async function zipOne(name: string, blob: Blob): Promise<Blob> {
  const data = new Uint8Array(await blob.arrayBuffer());
  const file = new TextEncoder().encode(name);
  const crc = crc32(data);
  // Champs communs aux deux en-têtes : version, UTF-8, sans compression, 1980-01-01, CRC, tailles, nom.
  const common = (v: DataView, at: number): void => {
    v.setUint16(at, 20, true);
    v.setUint16(at + 2, 0x0800, true);
    v.setUint16(at + 4, 0, true);
    v.setUint16(at + 6, 0, true);
    v.setUint16(at + 8, 0x21, true);
    v.setUint32(at + 10, crc, true);
    v.setUint32(at + 14, data.length, true);
    v.setUint32(at + 18, data.length, true);
    v.setUint16(at + 22, file.length, true);
  };
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true);
  common(local, 4);
  const central = new DataView(new ArrayBuffer(46));
  central.setUint32(0, 0x02014b50, true);
  central.setUint16(4, 20, true);
  common(central, 6);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, 1, true);
  end.setUint16(10, 1, true);
  end.setUint32(12, 46 + file.length, true);
  end.setUint32(16, 30 + file.length + data.length, true);
  return new Blob([local.buffer, file, data, central.buffer, file, end.buffer], { type: 'application/zip' });
}
