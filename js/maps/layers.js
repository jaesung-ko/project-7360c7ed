// layers.js — 복잡 B: 3개 층. 층마다 가운데 분리벽으로 좌/우 경로가 갈렸다가 깔때기로 합쳐진다.
// 한쪽 경로는 회전 막대, 반대쪽은 핀 숲이라 어느 길로 가느냐에 따라 순위가 뒤집힌다.
import { createBuilder } from './parts.js';

export const meta = { id: 'layers', name: '복잡 B · 갈림길', desc: '3층 갈림길: 회전 막대 길과 핀 숲 길이 합쳐지는 맵' };

/** 층 하나의 높이 구성 */
const LANE_LEN = 300; // 분리벽 길이
const FUNNEL_TOP = 320; // 층 시작 → 깔때기 시작(벽 쪽)
const FUNNEL_BOTTOM = 420; // 층 시작 → 깔때기 끝(가운데)

export function create() {
  const b = createBuilder(2300, 2230);
  const { W } = b;
  const MID = W / 2;

  // 3개 층. rotorLeft가 true면 왼쪽 길에 회전 막대, 오른쪽 길에 핀 숲
  const layers = [
    { y: 200, rotorLeft: true },
    { y: 710, rotorLeft: false },
    { y: 1220, rotorLeft: true },
  ];
  for (const { y, rotorLeft } of layers) {
    // 분리벽과, 꼭대기에 범퍼(선분 끝 위에서 균형을 잡고 멈추는 일을 막는다)
    b.seg(MID, y, MID, y + LANE_LEN);
    b.bumper(MID, y - 4, 10);

    // 회전 막대 길: 막대 두 개를 위아래로(휩쓸 원과 벽·분리벽 틈 50 이상)
    const rx = rotorLeft ? 100 : 300;
    b.rotor(rx, y + 90, 38, rotorLeft ? 1 : -1);
    b.rotor(rx, y + 220, 38, rotorLeft ? -1 : 1);

    // 핀 숲 길: 간격 38 엇갈림. 좌표는 길 폭 0~200 기준이고 오른쪽 길이면 200만큼 민다.
    // 분리벽(x=200±3)·외벽과의 틈은 33 이상.
    const xMin = rotorLeft ? MID : 0;
    for (let row = 0; row < 7; row++) {
      const py = y + 50 + row * 34;
      const xs = row % 2 === 0 ? [40, 78, 116, 154] : [59, 97, 135];
      for (const x of xs) b.pin(xMin + x, py);
    }

    // 합류 깔때기(틈 80)
    b.funnel(y + FUNNEL_TOP, y + FUNNEL_BOTTOM, 80);
  }

  // 마지막 구간: 범퍼 줄과 핀 2줄, 깔때기(틈 70) → 결승선
  for (const x of [80, 200, 320]) b.bumper(x, 1760, 15);
  b.pinField({ y0: 1850, rows: 3, dy: 40, dx: 48, offEven: 56, offOdd: 80 });
  b.funnel(2000, 2150, 70);
  return b.build();
}
