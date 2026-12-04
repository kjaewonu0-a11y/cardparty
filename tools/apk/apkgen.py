"""카드 파티! APK 조립: 바이너리 매니페스트(AXML) · resources.arsc · 아이콘 · 정렬 · APK 서명 v2"""
import io, os, struct, sys, zipfile, hashlib, datetime
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
import dexgen

PKG = 'com.cardparty.game'
APP_LABEL = '카드 파티!'
VERSION_CODE, VERSION_NAME = 6, '1.5'
EMO = '/home/claude/dl/npm/lobehub-fluent-emoji-3d-1.1.0/package/assets'
ANDROID_NS = 'http://schemas.android.com/apk/res/android'
A = {'theme': 0x01010000, 'label': 0x01010001, 'icon': 0x01010002, 'name': 0x01010003, 'exported': 0x01010010, 'launchMode': 0x0101001d,
     'screenOrientation': 0x0101001e, 'configChanges': 0x0101001f, 'minSdkVersion': 0x0101020c, 'versionCode': 0x0101021b, 'versionName': 0x0101021c,
     'windowSoftInputMode': 0x0101022b, 'targetSdkVersion': 0x01010270, 'allowBackup': 0x01010280, 'hardwareAccelerated': 0x010102d3,
     'drawable': 0x01010199, 'roundIcon': 0x0101052c}
THEME_FULLSCREEN = 0x0103022f  # @android:style/Theme.Material.NoActionBar.Fullscreen
R_LAUNCHER, R_FG, R_BG = 0x7f010000, 0x7f010001, 0x7f020000

# ---------------- 문자열 풀 (UTF-16) ----------------
def string_pool(strings):
    offs, blob = [], bytearray()
    for s in strings:
        u = s.encode('utf-16-le'); n = len(u) // 2; assert n < 0x8000
        offs.append(len(blob)); blob += struct.pack('<H', n) + u + b'\0\0'
    while len(blob) % 4: blob.append(0)
    hdr = 28; start = hdr + 4 * len(strings)
    body = b''.join(struct.pack('<I', o) for o in offs) + bytes(blob)
    return struct.pack('<HHIIIIII', 0x0001, hdr, hdr + len(body), len(strings), 0, 0, start, 0) + body

# ---------------- 바이너리 XML ----------------
def axml(root):
    """root = (tag, [(attrname, kind, value)], [children]); kind: str|dec|hex|bool|ref. android 네임스페이스 속성은 A에 있는 이름."""
    attr_names = []
    def walk(n):
        for a in n[1]:
            if a[0] in A and a[0] not in attr_names: attr_names.append(a[0])
        for c in n[2]: walk(c)
    walk(root)
    attr_names.sort(key=lambda k: A[k])
    strings = list(attr_names)
    def add(s):
        if s not in strings: strings.append(s)
        return strings.index(s)
    add('android'); add(ANDROID_NS)
    def collect(n):
        add(n[0])
        for name, kind, val in n[1]:
            add(name)
            if kind == 'str': add(val)
        for c in n[2]: collect(c)
    collect(root)
    S = {s: i for i, s in enumerate(strings)}
    out = bytearray(); line = [1]
    def start(n):
        attrs = sorted(n[1], key=lambda a: (0, A[a[0]]) if a[0] in A else (1, a[0]))
        body = bytearray()
        for name, kind, val in attrs:
            ns = S[ANDROID_NS] if name in A else 0xffffffff
            if kind == 'str': raw, t, d = S[val], 0x03, S[val]
            elif kind == 'dec': raw, t, d = 0xffffffff, 0x10, val & 0xffffffff
            elif kind == 'hex': raw, t, d = 0xffffffff, 0x11, val & 0xffffffff
            elif kind == 'bool': raw, t, d = 0xffffffff, 0x12, 0xffffffff if val else 0
            elif kind == 'ref': raw, t, d = 0xffffffff, 0x01, val
            body += struct.pack('<IIIHBBI', ns, S[name], raw, 8, 0, t, d)
        ext = struct.pack('<IIHHHHHH', 0xffffffff, S[n[0]], 20, 20, len(attrs), 0, 0, 0)
        out.extend(struct.pack('<HHIII', 0x0102, 16, 16 + len(ext) + len(body), line[0], 0xffffffff) + ext + body); line[0] += 1
        for c in n[2]: start(c)
        out.extend(struct.pack('<HHIIIII', 0x0103, 16, 24, line[0], 0xffffffff, 0xffffffff, S[n[0]])); line[0] += 1
    ns_start = struct.pack('<HHIIIII', 0x0100, 16, 24, 0, 0xffffffff, S['android'], S[ANDROID_NS])
    start(root)
    ns_end = struct.pack('<HHIIIII', 0x0101, 16, 24, line[0], 0xffffffff, S['android'], S[ANDROID_NS])
    resmap = struct.pack('<HHI', 0x0180, 8, 8 + 4 * len(attr_names)) + b''.join(struct.pack('<I', A[k]) for k in attr_names)
    body = string_pool(strings) + resmap + ns_start + bytes(out) + ns_end
    return struct.pack('<HHI', 0x0003, 8, 8 + len(body)) + body

def manifest():
    act = ('activity', [('name', 'str', PKG + '.MainActivity'), ('exported', 'bool', True), ('launchMode', 'dec', 1), ('screenOrientation', 'dec', 6),
                        ('configChanges', 'hex', 0x1FF0), ('windowSoftInputMode', 'hex', 0x10)],
           [('intent-filter', [], [('action', [('name', 'str', 'android.intent.action.MAIN')], []), ('category', [('name', 'str', 'android.intent.category.LAUNCHER')], [])])])
    app = ('application', [('theme', 'ref', THEME_FULLSCREEN), ('label', 'str', APP_LABEL), ('icon', 'ref', R_LAUNCHER), ('roundIcon', 'ref', R_LAUNCHER),
                           ('allowBackup', 'bool', True), ('hardwareAccelerated', 'bool', True)], [act])
    return axml(('manifest', [('versionCode', 'dec', VERSION_CODE), ('versionName', 'str', VERSION_NAME), ('package', 'str', PKG)],
                 [('uses-sdk', [('minSdkVersion', 'dec', 24), ('targetSdkVersion', 'dec', 34)], []),
                  ('uses-permission', [('name', 'str', 'android.permission.INTERNET')], []), app]))

def adaptive_icon_xml():
    return axml(('adaptive-icon', [], [('background', [('drawable', 'ref', R_BG)], []), ('foreground', [('drawable', 'ref', R_FG)], [])]))

# ---------------- resources.arsc ----------------
def res_config(density=0, sdk=0):
    c = bytearray(64); struct.pack_into('<I', c, 0, 64); struct.pack_into('<H', c, 14, density); struct.pack_into('<H', c, 24, sdk); return bytes(c)

def arsc(files):
    """files: {(density, sdk): {'launcher': path, 'fg': path}}"""
    values = []
    def vs(s):
        if s not in values: values.append(s)
        return values.index(s)
    for cfg in files.values():
        for p in cfg.values(): vs(p)
    type_names, key_names = ['mipmap', 'color'], ['ic_launcher', 'ic_fg', 'ic_bg']
    def entry(key, dtype, data): return struct.pack('<HHI', 8, 0, key) + struct.pack('<HBBI', 8, 0, dtype, data)
    def type_chunk(tid, cfg, entries):
        n = len(entries); hs = 20 + 64; offs, blob = [], bytearray()
        for e in entries:
            if e is None: offs.append(0xffffffff)
            else: offs.append(len(blob)); blob += e
        start = hs + 4 * n
        body = struct.pack('<BBHII', tid, 0, 0, n, start) + cfg + b''.join(struct.pack('<I', o) for o in offs) + bytes(blob)
        return struct.pack('<HHI', 0x0201, hs, 8 + len(body)) + body
    def spec(tid, flags):
        body = struct.pack('<BBHI', tid, 0, 0, len(flags)) + b''.join(struct.pack('<I', f) for f in flags)
        return struct.pack('<HHI', 0x0202, 16, 8 + len(body)) + body
    chunks = spec(1, [0x0100 | 0x0400, 0x0100])
    for (den, sdk), cfg in sorted(files.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        ents = [entry(0, 0x03, vs(cfg['launcher'])) if 'launcher' in cfg else None, entry(1, 0x03, vs(cfg['fg'])) if 'fg' in cfg else None]
        chunks += type_chunk(1, res_config(den, sdk), ents)
    chunks += spec(2, [0]) + type_chunk(2, res_config(), [entry(2, 0x1c, 0xff17907a)])
    tpool, kpool = string_pool(type_names), string_pool(key_names)
    name = PKG.encode('utf-16-le').ljust(256, b'\0')
    hs = 288; type_off = hs; key_off = hs + len(tpool)
    pkg_body = struct.pack('<I', 0x7f) + name + struct.pack('<IIIII', type_off, len(type_names), key_off, len(key_names), 0) + tpool + kpool + chunks
    pkg = struct.pack('<HHI', 0x0200, hs, 8 + len(pkg_body)) + pkg_body
    vpool = string_pool(values)
    body = struct.pack('<I', 1) + vpool + pkg
    return struct.pack('<HHI', 0x0002, 12, 8 + len(body)) + body

# ---------------- 아이콘 ----------------
def emo(code, size):
    return Image.open(os.path.join(EMO, code + '.webp')).convert('RGBA').resize((size, size), Image.LANCZOS)

def foreground(S):
    """적응형 아이콘 전경 (108dp 기준, 안전 영역 66dp 안에 그림)"""
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); u = S / 108
    for code, dx, ang, sz in (('2665-fe0f', -17, 18, 30), ('2660-fe0f', 17, -18, 30)):
        e = emo(code, int(sz * u)).rotate(ang, resample=Image.BICUBIC, expand=True)
        im.alpha_composite(e, (int(S / 2 + dx * u - e.width / 2), int(S / 2 - 12 * u - e.height / 2)))
    card = emo('1f0cf', int(52 * u))
    sh = Image.new('RGBA', card.size, (0, 0, 0, 0)); sh.putalpha(card.split()[3].point(lambda a: int(a * .35)))
    sh = sh.filter(ImageFilter.GaussianBlur(2 * u))
    im.alpha_composite(sh, (int(S / 2 - card.width / 2), int(S / 2 - card.height / 2 + 4 * u)))
    im.alpha_composite(card, (int(S / 2 - card.width / 2), int(S / 2 - card.height / 2 + 2 * u)))
    return im

def background(S):
    bg = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(bg)
    for y in range(S):
        t = y / S; c = tuple(int(a + (b - a) * t) for a, b in zip((39, 179, 148), (11, 93, 80)))
        d.line([(0, y), (S, y)], fill=c + (255,))
    for x in range(0, S, max(4, S // 18)):
        for y in range(0, S, max(4, S // 18)): d.ellipse([x, y, x + S / 160, y + S / 160], fill=(255, 255, 255, 26))
    return bg

def legacy_icon(S):
    big = 512; base = background(big)
    fg = foreground(int(big * 108 / 86))  # 72dp 아이콘에 맞춰 확대
    base.alpha_composite(fg.crop(((fg.width - big) // 2, (fg.height - big) // 2, (fg.width + big) // 2, (fg.height + big) // 2)))
    mask = Image.new('L', (big, big), 0); ImageDraw.Draw(mask).rounded_rectangle([8, 8, big - 8, big - 8], radius=110, fill=255)
    out = Image.new('RGBA', (big, big), (0, 0, 0, 0)); out.paste(base, (0, 0), mask)
    return out.resize((S, S), Image.LANCZOS)

def png(im):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()

# ---------------- ZIP (정렬) ----------------
FIXED = (2026, 12, 1, 9, 0, 0)
def write_zip(path, entries):
    with zipfile.ZipFile(path, 'w') as z:
        for name, data, store in entries:
            zi = zipfile.ZipInfo(name, FIXED); zi.compress_type = zipfile.ZIP_STORED if store else zipfile.ZIP_DEFLATED
            zi.create_system = 0
            if store:
                off = z.fp.tell(); base = off + 30 + len(name.encode())
                pad = (-(base + 6)) % 4
                zi.extra = struct.pack('<HHH', 0xD935, 2 + pad, 4) + b'\0' * pad
            z.writestr(zi, data, compresslevel=9 if not store else None)

# ---------------- APK 서명 v2 ----------------
def sign_v2(apk_path, key, cert_der):
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    data = open(apk_path, 'rb').read()
    eocd = data.rfind(b'PK\x05\x06'); cd_size, cd_off = struct.unpack('<II', data[eocd + 12:eocd + 20])
    sections = [data[:cd_off], data[cd_off:eocd], data[eocd:]]
    def chunked(sec):
        out = []
        for i in range(0, len(sec), 1 << 20):
            c = sec[i:i + (1 << 20)]; out.append(hashlib.sha256(b'\xa5' + struct.pack('<I', len(c)) + c).digest())
        return out
    digs = [d for s in sections for d in chunked(s)]
    top = hashlib.sha256(b'\x5a' + struct.pack('<I', len(digs)) + b''.join(digs)).digest()
    LP = lambda b: struct.pack('<I', len(b)) + b
    ALG = 0x0103  # RSASSA-PKCS1-v1_5 + SHA-256
    signed_data = LP(LP(struct.pack('<I', ALG) + LP(top))) + LP(LP(cert_der)) + LP(b'')
    sig = key.sign(signed_data, padding.PKCS1v15(), hashes.SHA256())
    pub = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    signer = LP(signed_data) + LP(LP(struct.pack('<I', ALG) + LP(sig))) + LP(pub)
    v2 = LP(LP(signer))
    pair = struct.pack('<Q', 4 + len(v2)) + struct.pack('<I', 0x7109871a) + v2
    size = len(pair) + 8 + 16
    block = struct.pack('<Q', size) + pair + struct.pack('<Q', size) + b'APK Sig Block 42'
    new_eocd = bytearray(data[eocd:]); struct.pack_into('<I', new_eocd, 16, cd_off + len(block))
    open(apk_path, 'wb').write(data[:cd_off] + block + data[cd_off:eocd] + bytes(new_eocd))

def load_or_make_key(dirp):
    from cryptography import x509
    from cryptography.x509.oid import NameOID
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    kp, cp = os.path.join(dirp, 'signing-key.pem'), os.path.join(dirp, 'signing-cert.der')
    if os.path.exists(kp):
        return serialization.load_pem_private_key(open(kp, 'rb').read(), None), open(cp, 'rb').read()
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'Card Party'), x509.NameAttribute(NameOID.ORGANIZATION_NAME, 'Card Party')])
    now = datetime.datetime(2026, 12, 1, tzinfo=datetime.timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(x509.random_serial_number())
            .not_valid_before(now).not_valid_after(now + datetime.timedelta(days=365 * 30)).sign(key, hashes.SHA256()))
    os.makedirs(dirp, exist_ok=True)
    open(kp, 'wb').write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    der = cert.public_bytes(serialization.Encoding.DER); open(cp, 'wb').write(der)
    return key, der

def build(html_path, out_apk, keydir):
    dexgen.build('/tmp/classes.dex'); dex = open('/tmp/classes.dex', 'rb').read()
    dens = {'mdpi': 160, 'hdpi': 240, 'xhdpi': 320, 'xxhdpi': 480, 'xxxhdpi': 640}
    entries = [('AndroidManifest.xml', manifest(), False), ('classes.dex', dex, False)]
    files, res = {}, []
    for q, d in dens.items():
        p = f'res/mipmap-{q}-v4/ic_launcher.png'; files.setdefault((d, 0), {})['launcher'] = p; res.append((p, png(legacy_icon(48 * d // 160)), True))
    fgp = 'res/mipmap-xxxhdpi-v4/ic_fg.png'; files[(640, 0)]['fg'] = fgp; res.append((fgp, png(foreground(432)), True))
    axp = 'res/mipmap-anydpi-v26/ic_launcher.xml'; files[(0xfffe, 26)] = {'launcher': axp}; res.append((axp, adaptive_icon_xml(), False))
    entries.append(('resources.arsc', arsc(files), True))
    entries += res
    entries.append(('assets/index.html', open(html_path, 'rb').read(), False))
    write_zip(out_apk, entries)
    key, der = load_or_make_key(keydir)
    sign_v2(out_apk, key, der)
    legacy_icon(512).save('/tmp/icon_preview.png');
    prev = background(432); prev.alpha_composite(foreground(432)); prev.save('/tmp/icon_adaptive_preview.png')
    return os.path.getsize(out_apk)

if __name__ == '__main__':
    print(build(sys.argv[1], sys.argv[2], sys.argv[3]), 'bytes')
