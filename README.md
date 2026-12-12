# GH Fan

Jogo de ritmo singleplayer de cinco faixas para navegador. Músicas de Adriano: **The Crack in the Dark** e **The Cage**.

[Jogar no GitHub Pages](https://lochesystem.github.io/ghfan/)

- Teclado: A, S, D, F, G e Esc para pausar.
- Toque: cinco botões abaixo da pista.
- Controle: LB, LT, RB, RT e A por padrão. Start pausa, direcional navega e A/B confirma/volta. Aperte um botão para ativar o controle no navegador. O menu permite remapear e ajustar o atraso.
- O mapa prioriza ataques no conteúdo harmônico e lateral da mixagem estéreo, com foco na faixa média da guitarra. Cada dificuldade usa seus próprios tempos em `docs/chart.js`, expressos em segundos e com faixas numeradas de 0 a 4.
- Para rodar localmente: `python3 -m http.server --directory docs 8000`.
- O GitHub Pages serve a pasta `docs` do branch `main`.

O mapa de **The Cage** foi criado com uma trilha estimada de guitarra, separada com Demucs. As notas seguem ataques e alturas estimados, distribuídos pelas cinco faixas do jogo. A execução usa a música completa.
