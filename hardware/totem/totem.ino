// V.E.R.D.E. - totem (melhoria 11): acende o LED da lixeira certa.
// O navegador (página /totem, Chrome ou Edge, Web Serial) manda uma letra e um "\n" pela USB, a 9600 baud:
//   R = vermelha (Plástico)  B = azul (Papel)  Y = amarela (Metal)  G = verde (Vidro)
//   M = marrom (Orgânico/Rejeito)  O = laranja (Descarte especial)
// O LED fica aceso 6 s (o mesmo tempo da tela). Placa: Arduino Uno/Nano. Cada LED com resistor de 220 ohms ao GND.

const char LETRAS[] = {'R', 'B', 'Y', 'G', 'M', 'O'};
const int PINOS[]   = { 2,   3,   4,   5,   6,   7 };
const int N = 6;
const unsigned long ACESO_MS = 6000;

unsigned long apagarEm = 0;

void apagarTodos() {
  for (int i = 0; i < N; i++) digitalWrite(PINOS[i], LOW);
}

void setup() {
  Serial.begin(9600);
  for (int i = 0; i < N; i++) pinMode(PINOS[i], OUTPUT);
  // teste rápido ao ligar: acende um por um
  for (int i = 0; i < N; i++) { digitalWrite(PINOS[i], HIGH); delay(150); digitalWrite(PINOS[i], LOW); }
}

void loop() {
  while (Serial.available() > 0) {
    char c = toupper(Serial.read());
    for (int i = 0; i < N; i++) {
      if (c == LETRAS[i]) {
        apagarTodos();
        digitalWrite(PINOS[i], HIGH);
        apagarEm = millis() + ACESO_MS;
        Serial.println(c);  // confirma o recebimento
      }
    }
  }
  if (apagarEm && millis() > apagarEm) { apagarTodos(); apagarEm = 0; }
}
