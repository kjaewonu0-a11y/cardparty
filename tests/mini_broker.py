"""테스트용 초소형 MQTT 3.1.1 브로커 (웹소켓, QoS0, 정확한 토픽 일치)"""
import asyncio, sys, websockets
subs = {}  # topic -> set(ws)
retained = {}  # topic -> packet
def enc_len(n):
    out = bytearray()
    while True:
        d = n % 128; n //= 128
        if n: d |= 128
        out.append(d)
        if not n: return bytes(out)
async def handle(ws):
    buf = b''
    try:
        async for msg in ws:
            buf += msg if isinstance(msg, bytes) else msg.encode()
            while len(buf) >= 2:
                mul, ln, i = 1, 0, 1
                while True:
                    if i >= len(buf): break
                    b = buf[i]; i += 1; ln += (b & 127) * mul; mul *= 128
                    if not b & 128: break
                else: break
                if len(buf) < i + ln: break
                t, body, buf = buf[0], buf[i:i+ln], buf[i+ln:]
                kind = t >> 4
                if kind == 1: await ws.send(bytes([0x20, 2, 0, 0]))
                elif kind == 8:
                    pid = body[:2]; p = 2; new = []
                    while p < len(body):
                        tl = body[p] << 8 | body[p+1]; topic = body[p+2:p+2+tl].decode(); p += 2 + tl + 1
                        subs.setdefault(topic, set()).add(ws)
                        new.append(topic)
                    await ws.send(bytes([0x90, 3]) + pid + b'\x00')
                    for tp in new:
                        if tp in retained: await ws.send(retained[tp])
                elif kind == 3:
                    tl = body[0] << 8 | body[1]; topic = body[2:2+tl].decode()
                    pkt = bytes([0x30]) + enc_len(len(body)) + body
                    if t & 1:
                        if len(body) == 2 + tl: retained.pop(topic, None); continue
                        retained[topic] = bytes([0x31]) + enc_len(len(body)) + body
                    for s in list(subs.get(topic, ())):
                        try: await s.send(pkt)
                        except Exception: pass
                elif kind == 12: await ws.send(bytes([0xD0, 0]))
                elif kind == 14: return
    finally:
        for s in subs.values(): s.discard(ws)
async def main(port):
    async with websockets.serve(handle, '127.0.0.1', port, subprotocols=['mqtt']):
        await asyncio.Future()
asyncio.run(main(int(sys.argv[1]) if len(sys.argv) > 1 else 18830))
