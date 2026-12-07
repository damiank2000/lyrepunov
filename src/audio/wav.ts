/** The 44-byte header of a 16-bit PCM WAV file. */
export function wavHeader(dataBytes: number, numChannels: number, sampleRate: number): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(44));
  const writeString = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  const bytesPerSample = 2;
  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true); // byte rate
  view.setUint16(32, numChannels * bytesPerSample, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeString(36, "data");
  view.setUint32(40, dataBytes, true);
  return view.buffer;
}

/**
 * A WAV file from chunks of interleaved 16-bit samples. The chunks become parts
 * of the Blob directly, so long recordings aren't copied into one big buffer.
 * (WAV samples are little-endian, as are the browsers' typed arrays in practice.)
 */
export function pcm16Wav(chunks: Int16Array[], numChannels: number, sampleRate: number): Blob {
  const dataBytes = chunks.reduce((n, c) => n + c.byteLength, 0);
  return new Blob([wavHeader(dataBytes, numChannels, sampleRate), ...chunks], { type: "audio/wav" });
}
