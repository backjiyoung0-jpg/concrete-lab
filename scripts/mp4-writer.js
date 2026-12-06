// H.264 영상 표본들을 일반 MP4 파일 하나로 묶는다 (외부 패키지 없음).
// 브라우저 WebCodecs(VideoEncoder)가 만든 표본과 avcC 설정값을 받아 ftyp·moov·mdat 상자를 쓴다.
"use strict";

function box(type, ...parts) {
  const body = Buffer.concat(parts);
  const h = Buffer.alloc(8);
  h.writeUInt32BE(body.length + 8, 0);
  h.write(type, 4, "latin1");
  return Buffer.concat([h, body]);
}
function full(type, version, flags, ...parts) {
  const vf = Buffer.alloc(4);
  vf.writeUInt32BE(((version & 0xff) << 24) | (flags & 0xffffff), 0);
  return box(type, vf, ...parts);
}
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x & 0xffff, i * 2)); return b; };
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/**
 * @param {{ width:number, height:number, timescale:number, avcC:Buffer,
 *           samples: { data:Buffer, duration:number, key:boolean }[] }} o
 */
function writeMp4(o) {
  const { width, height, timescale, avcC, samples } = o;
  const mediaDur = samples.reduce((a, s) => a + s.duration, 0);
  const movieDur = Math.round(mediaDur * 1000 / timescale); // mvhd 시간 단위 1000 = ms

  const ftyp = box("ftyp", Buffer.from("isom", "latin1"), u32(512), Buffer.from("isomiso2avc1mp41", "latin1"));

  const stts = [];
  samples.forEach((s) => { const l = stts[stts.length - 1]; if (l && l[1] === s.duration) l[0]++; else stts.push([1, s.duration]); });
  const keys = samples.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean);

  const avc1 = box("avc1",
    Buffer.alloc(6), u16(1), // 예약 6바이트, data_reference_index
    u16(0, 0), u32(0, 0, 0), u16(width, height),
    u32(0x00480000, 0x00480000, 0), u16(1),
    Buffer.alloc(32), u16(0x0018), Buffer.from([0xff, 0xff]),
    box("avcC", avcC));

  const build = (chunkOffset) => {
    const stbl = box("stbl",
      full("stsd", 0, 0, u32(1), avc1),
      full("stts", 0, 0, u32(stts.length), u32(...stts.flat())),
      full("stss", 0, 0, u32(keys.length), u32(...keys)),
      full("stsc", 0, 0, u32(1, 1, samples.length, 1)),
      full("stsz", 0, 0, u32(0, samples.length), u32(...samples.map((s) => s.data.length))),
      full("stco", 0, 0, u32(1, chunkOffset)));
    const minf = box("minf",
      full("vmhd", 0, 1, u16(0, 0, 0, 0)),
      box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))),
      stbl);
    const mdia = box("mdia",
      full("mdhd", 0, 0, u32(0, 0, timescale, mediaDur), u16(0x55c4, 0)), // 언어 und
      full("hdlr", 0, 0, u32(0), Buffer.from("vide", "latin1"), u32(0, 0, 0), Buffer.from("VideoHandler\0", "latin1")),
      minf);
    const tkhd = full("tkhd", 0, 3, u32(0, 0, 1, 0, movieDur, 0, 0), u16(0, 0, 0, 0), MATRIX, u32(width << 16, height << 16));
    const mvhd = full("mvhd", 0, 0, u32(0, 0, 1000, movieDur, 0x00010000), u16(0x0100), Buffer.alloc(10), MATRIX, u32(0, 0, 0, 0, 0, 0, 2));
    return box("moov", mvhd, box("trak", tkhd, mdia));
  };
  const moovLen = build(0).length;
  const moov = build(ftyp.length + moovLen + 8);
  const data = Buffer.concat(samples.map((s) => s.data));
  const mdatHead = Buffer.alloc(8);
  mdatHead.writeUInt32BE(data.length + 8, 0);
  mdatHead.write("mdat", 4, "latin1");
  return Buffer.concat([ftyp, moov, mdatHead, data]);
}

module.exports = { writeMp4 };
