# EMBERWICK

등불지기가 되어 물에 잠긴 240m 탑을 오르고, 꺼진 별을 다시 켜는 브라우저 3D 등반 게임입니다. 설치 없이 PC와 모바일에서 실행됩니다.

- 네 구역: 조수 폐허, 멈춘 태엽, 유리 서리, 별의 화로
- 날짜마다 바뀌는 "오늘의 탑"과 무작위 탑
- 벽 타기에 쓰는 **빛**은 땅에서 쉬면 회복되고, 그 최대치인 **기름**은 시간과 부상으로 줄어듭니다
- 기름병(회복), 쉼못(벽에서 휴식), 빛실(힘이 덜 드는 길), 낙하산(활공)
- 무너지는 발판, 승강판, 상승 기류, 돌풍, 화염
- 탑마다 숨은 불씨 12개, 같은 탑의 최고 기록을 보여 주는 유령, 난이도 3단계, 캐릭터 4종

| 조작 | PC | 모바일 |
|---|---|---|
| 이동 | WASD | 왼쪽 스틱 |
| 벽 붙잡기 | 왼쪽 클릭 / Shift 누르고 있기 | 잡기 |
| 점프 | Space | 점프 |
| 시점 | 마우스 | 화면 드래그 |
| 도구 | 1, 2, 3, 4 | 오른쪽 아래 버튼 |

로컬 실행: `python3 -m http.server` 후 http://localhost:8000

## 사용한 에셋

- 3D 모델과 캐릭터 애니메이션: [KayKit](https://kaylousberg.com) by Kay Lousberg, CC0 (`models/LICENSE-KayKit.txt`). Adventurers, Dungeon Remastered, Halloween Bits, Medieval Hexagon 팩에서 골라 `tools/pack-models.mjs`로 묶었습니다.
- 렌더링: [three.js](https://threejs.org), MIT

게임 이름, 이야기, 맵 생성, 규칙, 소리는 이 게임을 위해 만든 것입니다.
