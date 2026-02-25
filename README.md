# Vibe Motor Cycle: MacBook Sensor Fusion & 3D Game

MacBook Pro의 내장 센서를 활용한 실시간 대시보드 및 3D 레이싱 게임 프로젝트입니다. Apple Silicon MacBook의 가속도계, 자이로스코프, 리드 각도, 조도 센서 데이터를 실시간으로 추출하여 웹 기술로 시각화하고, 노트북의 움직임만으로 조작하는 독특한 게임 경험을 제공합니다.

## 주요 기능

### 1. 📊 MacBook Sensor Monitor
MacBook이 느끼는 물리적 변화를 실시간으로 시각화합니다.
- **움직임 감지**: Accelerometer(가속도계)와 Gyroscope(자이로스코프)를 통한 실시간 기울기 및 회전 데이터 측정.
- **리드 각도(Lid Angle)**: 화면을 덮거나 여는 각도를 정확하게 표시.
- **조도(ALS)**: 주변 환경의 밝기를 Lux 단위로 실시간 모니터링.
- **데이터 시각화**: Chart.js를 사용하여 부드러운 실시간 그래프 제공.

### 2. 🏎️ Wasteland Rider (3D Game)
노트북 자체를 컨트롤러로 사용하는 3D 레이싱 게임입니다.
- **모션 컨트롤**:
    - **조향**: 노트북을 좌우로 기울여 방향 전환.
    - **가속/제동**: 노트북을 앞/뒤로 기울여 속도 조절.
    - **점프**: 노트북을 위로 들어 올려 장애물 회피.
- **물리 엔진**: Three.js를 활용한 3D 환경 및 물리 로직 구현.
- **시각효과**: 충돌 시 화면 플래시 및 하트 시스템 적용.

### 3. 💓 Heartbeat Detector (Experimental)
MacBook의 가속도계를 활용하여 미세한 진동을 감지하고 심박수를 추정하는 BCG(Ballistocardiography) 방식의 실험 기능입니다.

## 기술 스택

- **Backend**: Python (MacBook 센서 데이터 추출 및 WebSocket 서버)
- **Real-time Communication**: WebSockets
- **Frontend**: HTML5, Vanilla CSS, JavaScript
- **3D Graphics**: Three.js
- **Data Visualization**: Chart.js
- **AI Assist**: Gemini 3.1 Pro (복잡한 3D 좌표 변환 및 물리 공식 산출 지원)

## 시작하기

### 요구 사항
- **Hardware**: Apple Silicon(M1, M2, M3 등)이 탑재된 MacBook
- **Software**: Python 3.x 환경

### 설치 및 실행

1. **Python 종속성 설치**:
   ```bash
   pip install websockets
   ```
   *(참고: 센서 데이터 추출을 위한 전용 모듈이 포함된 `apple-silicon-accelerometer` 폴더의 도구가 필요할 수 있습니다.)*

2. **서버 실행**:
   ```bash
   python sensor_monitor_server.py
   ```

3. **웹 접속**:
   - 센서 대시보드: `sensor_monitor/index.html`을 브라우저에서 엽니다.
   - 3D 게임: `game/index.html`을 브라우저에서 엽니다.

## 개발 노트
이 프로젝트의 핵심인 노트북 모션 기반 조작을 위해 복잡한 3D 좌표 및 물리 계산이 필요했습니다. **Gemini 3.1 Pro**를 활용하여 자이로스코프 데이터의 노이즈 필터링과 부드러운 조향 로직을 최적화하여 구현했습니다.

## 라이선스
MIT License
