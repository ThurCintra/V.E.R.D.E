# Totem do V.E.R.D.E. (piloto)

Uma tela ao lado das lixeiras. A pessoa mostra o item para a câmera e a tela diz, grande e em voz alta, em qual
lixeira jogar. Opcional: uma placa Arduino acende o LED da lixeira certa.

## O que precisa

- Um computador ou tablet com câmera e Chrome ou Edge, ligado ao servidor do V.E.R.D.E.
- Opcional: Arduino Uno ou Nano, 6 LEDs (vermelho, azul, amarelo, verde, marrom/branco, laranja), 6 resistores de 220 Ω e cabo USB.

## Montagem dos LEDs

| Lixeira | Letra | Pino |
|---|---|---|
| vermelha (Plástico) | R | 2 |
| azul (Papel) | B | 3 |
| amarela (Metal) | Y | 4 |
| verde (Vidro) | G | 5 |
| marrom (Orgânico/Rejeito) | M | 6 |
| laranja (Descarte especial) | O | 7 |

Cada LED: pino → resistor de 220 Ω → perna longa do LED; perna curta → GND. Grave `totem.ino` com a IDE do Arduino.
Ao ligar, os LEDs piscam um por um (teste).

## Uso

1. Abra `/totem` no Chrome ou Edge.
2. Opcional: "Conectar lixeira com LEDs (USB)" e escolha a porta do Arduino.
3. "Começar": abre em tela cheia. O item precisa aparecer em dois quadros seguidos para o totem indicar a lixeira
   (evita piscar com um palpite solto).

## Cuidados do piloto

- Deixe visível: "Esta câmera só identifica o lixo; nenhuma imagem é guardada." O totem não grava fotos.
- Registrar no impacto fica desligado por padrão.
- Combine com a escola, o prédio ou a cooperativa antes de instalar. É apoio, não substitui a triagem.
