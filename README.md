# 카드 파티! 소스 (source 브랜치)

`main` 브랜치는 GitHub Pages로 배포되는 웹 앱(빌드 결과)이고, 이 브랜치는 **원본 소스·빌드 도구·테스트**입니다.
서명 키는 들어 있지 않습니다.

| 폴더 | 내용 |
|---|---|
| `src/` | engine.js(상태 기계 `Match`·RNG·저장·UI·카드), games1~3.js(게임 7종), dxm.js(박진감 이스터에그 힌트), data.js(스토리·규칙서), net.js(온라인 MQTT·재연결), app.js(화면), style.css, index.html |
| `tools/build.py` | 단일 HTML 빌드 (이모지 webp·폰트 서브셋 인라인) |
| `tools/web/webgen.py` | 아이폰/웹 앱 배포 폴더 (manifest·서비스 워커·아이콘) |
| `tools/apk/` | Android SDK 없이 APK 만들기: dexgen.py(WebView 액티비티 DEX), apkgen.py(매니페스트·리소스·정렬·v2 서명) |
| `tests/` | 규칙 단위 테스트(node), Playwright 자동 플레이·핫시트·온라인(로컬 미니 브로커)·끊김 복구·웹 앱 테스트 |
| `assets/` | 주아체 Jua (SIL OFL 1.1, `OFL.txt`) |

## 시작
```sh
sh setup.sh                      # /home/claude 아래로 배치 + 이모지 에셋(npm) 받기
python3 /home/claude/tools/build.py
python3 /home/claude/tools/web/webgen.py
python3 /home/claude/tools/apk/apkgen.py /home/claude/build/dist/index.html out.apk /home/claude/build/keys
```

에셋: Microsoft Fluent Emoji 3D (MIT, npm `@lobehub/fluent-emoji-3d`), 주아체 Jua (SIL OFL). 카드 그림과 효과음은 직접 만든 것.
