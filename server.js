const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
// Express CORS 설정
app.use(cors());

const server = http.createServer(app);
// Socket.io CORS 설정 (GitHub Pages에서의 접근 허용)
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

let waitingPlayer = null;
const rooms = {}; // socket.id를 키로 방 이름을 저장

io.on('connection', (socket) => {
  console.log('클라이언트 접속:', socket.id);

  // 1대1 매칭 로직
  if (waitingPlayer && waitingPlayer.id !== socket.id) {
    // 대기 중인 플레이어가 있으면 매칭 성사
    const roomId = `room_${socket.id}`;
    const player1 = waitingPlayer;
    const player2 = socket;

    player1.join(roomId);
    player2.join(roomId);

    rooms[player1.id] = roomId;
    rooms[player2.id] = roomId;

    waitingPlayer = null; // 대기열 초기화

    // 양쪽 클라이언트에 매칭 성공 알림
    io.to(roomId).emit('matchFound', { message: '상대방을 찾았습니다! 3초 후 시작합니다.' });

    // 3초 카운트다운 후 게임 시작
    setTimeout(() => {
      io.to(roomId).emit('gameStart', { message: '시작!' });
    }, 3000);

  } else {
    // 대기 중인 플레이어가 없으면 대기열에 등록
    waitingPlayer = socket;
    socket.emit('waiting', { message: '상대방을 기다리는 중입니다...' });
  }

  // 타자 진행도 공유 로직
  socket.on('progress', (data) => {
    const roomId = rooms[socket.id];
    if (roomId) {
      // 나를 제외한 방 안의 다른 사람(상대방)에게 내 진행도 전송
      socket.to(roomId).emit('opponentProgress', data.percent);
    }
  });

  // 승리 판정 로직
  socket.on('gameWin', () => {
    const roomId = rooms[socket.id];
    if (roomId) {
      // 방 전체에 게임 종료 알림과 승리자 ID 전송
      io.to(roomId).emit('gameOver', { winnerId: socket.id });
    }
  });

  // 연결 종료 처리
  socket.on('disconnect', () => {
    console.log('클라이언트 접속 해제:', socket.id);
    if (waitingPlayer && waitingPlayer.id === socket.id) {
      waitingPlayer = null;
    }
    const roomId = rooms[socket.id];
    if (roomId) {
      socket.to(roomId).emit('opponentLeft', { message: '상대방의 연결이 끊겼습니다.' });
      delete rooms[socket.id];
    }
  });
});

// 호스팅 환경의 동적 포트 할당 지원
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`서버가 포트 ${PORT}에서 실행 중입니다.`);
});