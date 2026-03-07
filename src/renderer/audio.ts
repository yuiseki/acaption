export const PRE_ROLL_MS = 500;
export const POST_ROLL_MS = 500;
export const LEVEL_FRAME_MS = 20;

export type ParsedWavFile = {
  channels: number;
  sampleRate: number;
  samples: number[];
};

export type SpeakPlan = ParsedWavFile & {
  levels: number[];
  audioDurationMs: number;
  visibleDurationMs: number;
};

export function computeRmsLevels(
  samples: number[],
  channels: number,
  sampleRate: number,
  frameMs: number,
): number[] {
  if (!samples.length || channels <= 0 || sampleRate <= 0 || frameMs <= 0) {
    return [];
  }

  const framesPerChunk = Math.max(1, Math.floor((sampleRate * frameMs) / 1000));
  const samplesPerChunk = framesPerChunk * channels;
  const levels: number[] = [];

  for (let index = 0; index < samples.length; index += samplesPerChunk) {
    const chunk = samples.slice(index, index + samplesPerChunk);
    if (!chunk.length) {
      continue;
    }

    let power = 0;
    for (const sample of chunk) {
      power += sample * sample;
    }
    levels.push(Math.min(1, Math.max(0, Math.sqrt(power / chunk.length))));
  }

  return levels;
}

function readAscii(view: DataView, offset: number, length: number): string {
  let value = '';
  for (let index = 0; index < length; index += 1) {
    value += String.fromCharCode(view.getUint8(offset + index));
  }
  return value;
}

function readInt24LE(view: DataView, offset: number): number {
  const byte0 = view.getUint8(offset);
  const byte1 = view.getUint8(offset + 1);
  const byte2 = view.getUint8(offset + 2);
  const value = byte0 | (byte1 << 8) | (byte2 << 16);
  return value & 0x800000 ? value | ~0xffffff : value;
}

export function parseWavFile(buffer: ArrayBuffer): ParsedWavFile {
  const view = new DataView(buffer);
  if (readAscii(view, 0, 4) !== 'RIFF' || readAscii(view, 8, 4) !== 'WAVE') {
    throw new Error('unsupported wav container');
  }

  let offset = 12;
  let formatCode = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= view.byteLength) {
    const chunkId = readAscii(view, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkDataOffset = offset + 8;

    if (chunkId === 'fmt ') {
      formatCode = view.getUint16(chunkDataOffset, true);
      channels = view.getUint16(chunkDataOffset + 2, true);
      sampleRate = view.getUint32(chunkDataOffset + 4, true);
      bitsPerSample = view.getUint16(chunkDataOffset + 14, true);
    } else if (chunkId === 'data') {
      dataOffset = chunkDataOffset;
      dataSize = chunkSize;
      break;
    }

    offset = chunkDataOffset + chunkSize + (chunkSize % 2);
  }

  if (!channels || !sampleRate || !bitsPerSample || dataOffset < 0) {
    throw new Error('wav missing fmt or data chunk');
  }

  const endOffset = Math.min(view.byteLength, dataOffset + dataSize);
  const samples: number[] = [];

  switch (formatCode) {
    case 1:
      if (bitsPerSample === 16) {
        for (let cursor = dataOffset; cursor + 2 <= endOffset; cursor += 2) {
          samples.push(view.getInt16(cursor, true) / 32767);
        }
      } else if (bitsPerSample === 24) {
        for (let cursor = dataOffset; cursor + 3 <= endOffset; cursor += 3) {
          samples.push(readInt24LE(view, cursor) / 8388607);
        }
      } else if (bitsPerSample === 32) {
        for (let cursor = dataOffset; cursor + 4 <= endOffset; cursor += 4) {
          samples.push(view.getInt32(cursor, true) / 2147483647);
        }
      } else {
        throw new Error(`unsupported wav bit depth: ${bitsPerSample}`);
      }
      break;
    case 3:
      if (bitsPerSample !== 32) {
        throw new Error(`unsupported wav float bit depth: ${bitsPerSample}`);
      }
      for (let cursor = dataOffset; cursor + 4 <= endOffset; cursor += 4) {
        samples.push(view.getFloat32(cursor, true));
      }
      break;
    default:
      throw new Error(`unsupported wav format code: ${formatCode}`);
  }

  return {
    channels,
    sampleRate,
    samples: samples.map((sample) => {
      if (sample >= 1) {
        return 1;
      }
      if (sample <= -1) {
        return -1;
      }
      return sample;
    }),
  };
}

export function toSpeakPlan(parsed: ParsedWavFile): SpeakPlan {
  const audioDurationMs = Math.round(
    ((parsed.samples.length / parsed.channels) / parsed.sampleRate) * 1000,
  );
  return {
    ...parsed,
    levels: computeRmsLevels(
      parsed.samples,
      parsed.channels,
      parsed.sampleRate,
      LEVEL_FRAME_MS,
    ),
    audioDurationMs,
    visibleDurationMs: PRE_ROLL_MS + audioDurationMs + POST_ROLL_MS,
  };
}
