# Ceti Sandbox для Android

Ceti Sandbox — автономная симуляция планет и звёзд. Android-приложение открывает игру в системном WebView. Все карты, модели и код входят в APK. Для игры требуется Android 8.0 или новее и актуальный Android System WebView с поддержкой WebGL.

Исходная браузерная версия находится в папке `game`. Описание управления и результаты её проверок приведены в [UPDATE.md](game/UPDATE.md). Авторы и условия использования карт перечислены в [MAPS.md](game/MAPS.md) и [CREDITS.txt](game/assets/CREDITS.txt). В частности, несколько карт распространяются на некоммерческих условиях CC BY-NC-SA.

## Сборка

Установите JDK, Android SDK Platform 35, Android SDK Build-Tools 35.0.1, Python 3 и утилиту zip. Укажите пути в переменных `JAVA_HOME` и `ANDROID_SDK_ROOT`. Для сборки нужен ключ PKCS12 с псевдонимом `ceti`. Укажите путь к ключу в `CETI_SIGNING_KEY` и путь к файлу с его паролем в `CETI_SIGNING_PASS`. Храните оба файла вне репозитория.

Запустите `bash android/build.sh`. Подписанный пакет будет в `android/out/CetiSandbox.apk`. Чтобы установить новую версию поверх старой, подписывайте обновления тем же ключом и увеличивайте `versionCode` в манифесте.
