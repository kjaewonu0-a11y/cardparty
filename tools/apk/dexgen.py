"""MainActivity(WebView 래퍼) DEX 파일 생성기 — javac로 검증한 동일 동작을 Dalvik 바이트코드로 직접 작성."""
import struct, hashlib, zlib

PKG_CLS = 'Lcom/cardparty/game/MainActivity;'
ACT, WV, WS = 'Landroid/app/Activity;', 'Landroid/webkit/WebView;', 'Landroid/webkit/WebSettings;'
WIN, VIEW, BUNDLE, CTX = 'Landroid/view/Window;', 'Landroid/view/View;', 'Landroid/os/Bundle;', 'Landroid/content/Context;'
OBJ, STR, VCB, JSI = 'Ljava/lang/Object;', 'Ljava/lang/String;', 'Landroid/webkit/ValueCallback;', 'Landroid/webkit/JavascriptInterface;'
C = PKG_CLS
METHODS = [
    (ACT, '<init>', 'V', ()), (ACT, 'onCreate', 'V', (BUNDLE,)), (ACT, 'onPause', 'V', ()), (ACT, 'onResume', 'V', ()), (ACT, 'onWindowFocusChanged', 'V', ('Z',)),
    (C, '<init>', 'V', ()), (C, 'onCreate', 'V', (BUNDLE,)), (C, 'onBackPressed', 'V', ()), (C, 'onPause', 'V', ()), (C, 'onResume', 'V', ()),
    (C, 'onWindowFocusChanged', 'V', ('Z',)), (C, 'exit', 'V', ()), (C, 'setContentView', 'V', (VIEW,)), (C, 'getWindow', WIN, ()), (C, 'finish', 'V', ()),
    (WV, '<init>', 'V', (CTX,)), (WV, 'setBackgroundColor', 'V', ('I',)), (WV, 'getSettings', WS, ()), (WV, 'addJavascriptInterface', 'V', (OBJ, STR)),
    (WV, 'loadUrl', 'V', (STR,)), (WV, 'evaluateJavascript', 'V', (STR, VCB)), (WV, 'onPause', 'V', ()), (WV, 'onResume', 'V', ()),
    (WS, 'setJavaScriptEnabled', 'V', ('Z',)), (WS, 'setDomStorageEnabled', 'V', ('Z',)), (WS, 'setTextZoom', 'V', ('I',)),
    (WIN, 'addFlags', 'V', ('I',)), (WIN, 'getDecorView', VIEW, ()), (VIEW, 'setSystemUiVisibility', 'V', ('I',)),
]
FIELDS = [(C, 'w', WV)]
CONSTS = ['Android', 'file:///android_asset/index.html', 'window.onAndroidBack&&window.onAndroidBack()']


def uleb(n):
    out = bytearray()
    while True:
        b = n & 0x7f; n >>= 7
        out.append(b | 0x80 if n else b)
        if not n: return bytes(out)


def shorty(ret, params):
    s = lambda t: 'L' if t[0] in 'L[' else t
    return s(ret) + ''.join(s(p) for p in params)


def build(out_path):
    types = {C, ACT, JSI}
    for c, n, r, ps in METHODS: types |= {c, r, *ps}
    for c, n, t in FIELDS: types |= {c, t}
    protos = sorted({(r, ps) for _, _, r, ps in METHODS})
    strings = set(types) | {n for _, n, _, _ in METHODS} | {n for _, n, _ in FIELDS} | {shorty(r, ps) for r, ps in protos} | set(CONSTS)
    for s in strings: assert s.isascii()
    strings = sorted(strings)                       # ASCII → UTF-16 순서와 동일
    sidx = {s: i for i, s in enumerate(strings)}
    types = sorted(types, key=lambda t: sidx[t]); tidx = {t: i for i, t in enumerate(types)}
    protos.sort(key=lambda p: (tidx[p[0]], [tidx[x] for x in p[1]])); pidx = {p: i for i, p in enumerate(protos)}
    fields = sorted(FIELDS, key=lambda f: (tidx[f[0]], sidx[f[1]], tidx[f[2]])); fidx = {(f[0], f[1]): i for i, f in enumerate(fields)}
    meths = sorted(METHODS, key=lambda m: (tidx[m[0]], sidx[m[1]], pidx[(m[2], m[3])])); midx = {(m[0], m[1]): i for i, m in enumerate(meths)}
    M = lambda c, n: midx[(c, n)]

    # ---- 명령어 어셈블러 ----
    def inv(op, regs, mi):
        A = len(regs); r = list(regs) + [0] * (5 - len(regs)); c, d, e, f, g = r
        return [(A << 12) | (g << 8) | op, mi, (f << 12) | (e << 8) | (d << 4) | c]
    V, S, D = (lambda regs, m: inv(0x6e, regs, m)), (lambda regs, m: inv(0x6f, regs, m)), (lambda regs, m: inv(0x70, regs, m))
    new_inst = lambda a, t: [(a << 8) | 0x22, tidx[t]]
    cstr = lambda a, s: [(a << 8) | 0x1a, sidx[s]]
    iput_o = lambda a, b, f: [(b << 12) | (a << 8) | 0x5b, f]
    iget_o = lambda a, b, f: [(b << 12) | (a << 8) | 0x54, f]
    mro = lambda a: [(a << 8) | 0x0c]
    c4 = lambda a, v: [((v & 0xf) << 12) | (a << 8) | 0x12]
    c16 = lambda a, v: [(a << 8) | 0x13, v & 0xffff]
    c32 = lambda a, v: [(a << 8) | 0x14, v & 0xffff, (v >> 16) & 0xffff]
    RET = [0x000e]
    FW = fidx[(C, 'w')]
    J = lambda *parts: [x for p in parts for x in p]
    codes = {  # 이름: (registers, ins, outs, insns)
        '<init>': (1, 1, 1, J(D([0], M(ACT, '<init>')), RET)),
        'onCreate': (6, 2, 3, J(
            S([4, 5], M(ACT, 'onCreate')), new_inst(0, WV), D([0, 4], M(WV, '<init>')), iput_o(0, 4, FW),
            c32(2, 0xff138570), V([0, 2], M(WV, 'setBackgroundColor')),
            V([0], M(WV, 'getSettings')), mro(1), c4(2, 1), V([1, 2], M(WS, 'setJavaScriptEnabled')), V([1, 2], M(WS, 'setDomStorageEnabled')),
            c16(2, 100), V([1, 2], M(WS, 'setTextZoom')),
            cstr(1, 'Android'), V([0, 4, 1], M(WV, 'addJavascriptInterface')),
            cstr(1, 'file:///android_asset/index.html'), V([0, 1], M(WV, 'loadUrl')),
            V([4, 0], M(C, 'setContentView')), V([4], M(C, 'getWindow')), mro(1), c16(2, 0x80), V([1, 2], M(WIN, 'addFlags')), RET)),
        'onBackPressed': (4, 1, 3, J(iget_o(0, 3, FW), cstr(1, 'window.onAndroidBack&&window.onAndroidBack()'), c4(2, 0), V([0, 1, 2], M(WV, 'evaluateJavascript')), RET)),
        'onPause': (2, 1, 1, J(S([1], M(ACT, 'onPause')), iget_o(0, 1, FW), V([0], M(WV, 'onPause')), RET)),
        'onResume': (2, 1, 1, J(S([1], M(ACT, 'onResume')), iget_o(0, 1, FW), V([0], M(WV, 'onResume')), RET)),
        'onWindowFocusChanged': (4, 2, 2, J(S([2, 3], M(ACT, 'onWindowFocusChanged')), V([2], M(C, 'getWindow')), mro(0), V([0], M(WIN, 'getDecorView')), mro(0), c16(1, 0x1706), V([0, 1], M(VIEW, 'setSystemUiVisibility')), RET)),
        'exit': (1, 1, 1, J(V([0], M(C, 'finish')), RET)),
    }
    ACC = {'<init>': 0x10001, 'onCreate': 0x4, 'onPause': 0x4, 'onResume': 0x4, 'onBackPressed': 0x1, 'onWindowFocusChanged': 0x1, 'exit': 0x1}

    # ---- 레이아웃 ----
    off = 0x70
    o_str = off; off += 4 * len(strings)
    o_typ = off; off += 4 * len(types)
    o_pro = off; off += 12 * len(protos)
    o_fld = off; off += 8 * len(fields)
    o_met = off; off += 8 * len(meths)
    o_cls = off; off += 32
    data_off = (off + 3) & ~3
    data = bytearray()
    cur = lambda: data_off + len(data)
    def align(n):
        while cur() % n: data.append(0)
    align(4)
    code_off, first_code = {}, None
    order = sorted(codes, key=lambda n: M(C, n))
    for n in order:
        align(4); code_off[n] = cur(); first_code = first_code or cur()
        r, i, o, ins = codes[n]
        data += struct.pack('<HHHHII', r, i, o, 0, 0, len(ins)) + struct.pack('<%dH' % len(ins), *ins)
    tls = sorted({ps for _, ps in protos if ps}, key=lambda ps: [tidx[x] for x in ps]); tl_off = {}
    align(4); first_tl = cur()
    for ps in tls:
        align(4); tl_off[ps] = cur(); data += struct.pack('<I', len(ps)) + b''.join(struct.pack('<H', tidx[x]) for x in ps)
    first_sd = cur(); sd_off = []
    for s in strings: sd_off.append(cur()); data += uleb(len(s)) + s.encode() + b'\0'
    ann_off = cur(); data += bytes([0x01]) + uleb(tidx[JSI]) + uleb(0)
    cd_off = cur()
    direct = [n for n in order if n == '<init>']; virt = [n for n in order if n != '<init>']
    cd = uleb(0) + uleb(1) + uleb(len(direct)) + uleb(len(virt)) + uleb(FW) + uleb(0x2)
    for grp in (direct, virt):
        prev = 0
        for k, n in enumerate(grp):
            mi = M(C, n); cd += uleb(mi - prev if k else mi) + uleb(ACC[n]) + uleb(code_off[n]); prev = mi
    data += cd
    align(4); aset_off = cur(); data += struct.pack('<II', 1, ann_off)
    align(4); adir_off = cur(); data += struct.pack('<IIIIII', 0, 0, 1, 0, M(C, 'exit'), aset_off)
    align(4); map_off = cur()
    items = [(0x0000, 1, 0), (0x0001, len(strings), o_str), (0x0002, len(types), o_typ), (0x0003, len(protos), o_pro), (0x0004, len(fields), o_fld),
             (0x0005, len(meths), o_met), (0x0006, 1, o_cls), (0x2001, len(codes), first_code), (0x1001, len(tls), first_tl), (0x2002, len(strings), first_sd),
             (0x2004, 1, ann_off), (0x2000, 1, cd_off), (0x1003, 1, aset_off), (0x2006, 1, adir_off), (0x1000, 1, map_off)]
    data += struct.pack('<I', len(items)) + b''.join(struct.pack('<HHII', t, 0, n, o) for t, n, o in items)
    size = data_off + len(data)

    f = bytearray(size)
    f[o_str:o_str + 4 * len(strings)] = b''.join(struct.pack('<I', x) for x in sd_off)
    f[o_typ:o_typ + 4 * len(types)] = b''.join(struct.pack('<I', sidx[t]) for t in types)
    f[o_pro:o_pro + 12 * len(protos)] = b''.join(struct.pack('<III', sidx[shorty(r, ps)], tidx[r], tl_off[ps] if ps else 0) for r, ps in protos)
    f[o_fld:o_fld + 8 * len(fields)] = b''.join(struct.pack('<HHI', tidx[c], tidx[t], sidx[n]) for c, n, t in fields)
    f[o_met:o_met + 8 * len(meths)] = b''.join(struct.pack('<HHI', tidx[c], pidx[(r, ps)], sidx[n]) for c, n, r, ps in meths)
    f[o_cls:o_cls + 32] = struct.pack('<IIIIIIII', tidx[C], 0x1, tidx[ACT], 0, 0xffffffff, adir_off, cd_off, 0)
    f[data_off:] = data
    hdr = b'dex\n035\0' + b'\0' * 24 + struct.pack('<IIIIII', size, 0x70, 0x12345678, 0, 0, map_off) + struct.pack(
        '<IIIIIIIIIIIIII', len(strings), o_str, len(types), o_typ, len(protos), o_pro, len(fields), o_fld, len(meths), o_met, 1, o_cls, size - data_off, data_off)
    f[0:0x70] = hdr
    f[12:32] = hashlib.sha1(bytes(f[32:])).digest()
    f[8:12] = struct.pack('<I', zlib.adler32(bytes(f[12:])) & 0xffffffff)
    open(out_path, 'wb').write(f)
    return size


if __name__ == '__main__':
    import sys
    print(build(sys.argv[1] if len(sys.argv) > 1 else '/tmp/classes.dex'), 'bytes')
