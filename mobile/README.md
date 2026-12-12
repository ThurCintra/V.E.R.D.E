# V.E.R.D.E. para Android

O app é a mesma interface do site (`web/out`) dentro de um aplicativo Android (Capacitor). A busca, as dicas, o
quiz e o jogo funcionam sem internet; **a análise das fotos precisa de um servidor do V.E.R.D.E.** Na primeira tela,
"Servidor do V.E.R.D.E." pede o endereço: o site público, o servidor da escola ou um computador da mesma rede
(ex.: `http://192.168.0.10:8000`, com a API aberta com `--host 0.0.0.0`).

## Gerar o APK

Precisa do Android Studio (traz o Java e o Android SDK).

```powershell
cd mobile
npm install
npm run apk
```

`npm run apk` compila o site, copia para o projeto Android e gera
`android/app/build/outputs/apk/debug/app-debug.apk`. Para testar, copie o APK para o celular e instale (é preciso
permitir "instalar apps desconhecidos"). Para a Play Store, gere um APK/AAB **assinado** pelo Android Studio
(Build → Generate Signed Bundle) com a sua chave; a chave não vai para o repositório.

Para abrir no Android Studio: `npx cap open android`.

## Permissões

Câmera (fotos, ao vivo, código de barras), localização aproximada (só quando a pessoa pede a cidade ou o mapa) e
microfone (perguntas por voz). O Android pergunta cada uma na primeira vez.
