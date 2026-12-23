#!/bin/bash
# 오라클 서버에서 실행 (tunnel.js 가 자동으로 실행, 2026-12-08)
# 본사에 둔 기기(안드로이드폰·미니 PC)를 Tailscale '출구 노드'로 쓰고, 서버에는 127.0.0.1:1055 SOCKS5 통로만 엶.
# 사용자공간 모드라 서버의 다른 접속(n8n·블로그 자동화 등)은 그대로이고, 이 통로를 지정한 수집기만 본사 인터넷으로 나감.
# 첫 줄(표준 입력)로 Tailscale 인증 키를 받음(명령줄에 안 남게). 비어 있으면 이미 로그인된 것으로 보고 넘어감.
set -e
read -r TS_KEY || true
if ! command -v tailscale >/dev/null 2>&1; then
  echo "Tailscale 설치 중..."
  curl -fsSL https://tailscale.com/install.sh | sh
fi
F=/etc/default/tailscaled
WANT='FLAGS="--tun=userspace-networking --socks5-server=127.0.0.1:1055"'
if ! sudo grep -q 'socks5-server=127.0.0.1:1055' "$F" 2>/dev/null; then
  if sudo grep -q '^FLAGS=' "$F" 2>/dev/null; then sudo sed -i "s|^FLAGS=.*|$WANT|" "$F"; else echo "$WANT" | sudo tee -a "$F" >/dev/null; fi
  sudo systemctl enable tailscaled >/dev/null 2>&1 || true
  sudo systemctl restart tailscaled
  sleep 4
fi
if [ -n "$TS_KEY" ]; then
  # 새 키를 주면 다른 Tailscale 계정으로도 다시 붙게(2026-12-17 통로 폰·계정 교체): 예전 로그인·예전 출구 노드 값을 지우고 새로 로그인
  sudo tailscale up --authkey="$TS_KEY" --hostname=donway-oracle --accept-dns=false --reset --force-reauth
  sleep 3
fi
# 출구 노드로 켜진 본사 기기 고르기 (켜져 있는 것 중 첫 번째)
EX=$(tailscale status --json | node -e '
let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const j=JSON.parse(s);
const p=Object.values(j.Peer||{}).filter(x=>x.ExitNodeOption&&x.Online);
if(p.length)console.log(p[0].TailscaleIPs[0]+" "+p[0].HostName);});')
if [ -z "$EX" ]; then
  echo "출구 노드로 켜진 기기가 없어요. 본사 기기의 Tailscale 에서 '출구 노드로 실행'을 켜고, Tailscale 관리 화면에서 그 기기의 '출구 노드' 사용을 허용한 뒤 다시 실행해 주세요."
  exit 3
fi
echo "본사 기기: ${EX#* }"
sudo tailscale set --exit-node="${EX%% *}" --exit-node-allow-lan-access=false
sleep 3
C=$(curl -s --max-time 20 -x socks5h://127.0.0.1:1055 https://ipinfo.io/country || true)
echo "통로로 나가는 나라: ${C:-확인 실패}"
[ "$C" = "KR" ] || { echo "한국으로 나가지 않아요. 본사 기기가 켜져 있고 와이파이에 연결돼 있는지 확인해 주세요."; exit 4; }
echo "본사 통로 준비 완료 (socks5://127.0.0.1:1055)"
