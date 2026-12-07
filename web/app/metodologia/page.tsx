import { CATEGORIAS, br } from "@/lib/categorias";
import { Selo } from "@/components/Lixeira";

// Os mesmos fatores de src/impact.py (FACTORS) e os pesos médios de src/recycling.py (DEFAULT_WEIGHT_G).
// Se mudar lá, mude aqui.
const FATORES: Record<string, { co2: number; kwh: number; agua: number; peso: number; nota: string }> = {
  "Plástico": { co2: 1.1, kwh: 5.3, agua: 2, peso: 25, nota: "varia muito com o tipo (PET, PEAD, PP)" },
  "Papel": { co2: 3.5, kwh: 3.5, agua: 30, peso: 60, nota: "papel branco poupa mais que papelão" },
  "Metal": { co2: 4.0, kwh: 12, agua: 6, peso: 20, nota: "mistura de alumínio (poupa muito) e aço (poupa menos)" },
  "Vidro": { co2: 0.3, kwh: 0.64, agua: 1, peso: 250, nota: "o ganho é pequeno por kg, mas o vidro é pesado" },
  "Orgânico/Rejeito": { co2: 0.2, kwh: 0, agua: 0, peso: 100, nota: "só o que for compostado (evita metano no aterro)" },
};

// Números de reports/ (os mesmos de web/public/modelo.json, gerado por scripts/exportar_modelo_web.py)
const ACERTO = [
  { onde: "Um objeto por foto, fundo limpo (TrashNet, 379 fotos)", valor: "cerca de 92%" },
  { onde: "Um objeto por foto, fotos variadas da internet (TrashBox, 1.793 fotos)", valor: "cerca de 90%" },
  { onde: "Vários objetos na foto (modo normal): TrashNet / TrashBox", valor: "cerca de 81% / 70%" },
  { onde: "Lixo de verdade no chão, vários objetos (TACO, 640 objetos)", valor: "acha só 1 em cada 7; dos que acha, acerta cerca de metade" },
];

export default function Metodologia() {
  return (
    <article className="texto">
      <h1 className="titulo">Como o V.E.R.D.E. calcula e onde ele erra</h1>

      <h2 className="subtitulo" id="impacto">O impacto é uma estimativa</h2>
      <p>
        Os números de CO₂, energia e água são <b>ordem de grandeza, não medição</b>. O V.E.R.D.E. não pesa nada: ele
        usa um <b>peso médio</b> por item e multiplica por um <b>fator por kg</b> reciclado em vez de ir para o aterro
        (a linha de base). Os fatores vêm de referências como o <b>EPA WARM</b> (emissões) e o <b>CEMPRE</b> (energia e
        água) e mudam muito com o tipo exato do material. Servem para acompanhar a tendência (estou separando mais ou
        menos?), não para relatório oficial.
      </p>
      <div className="tabela-wrap">
        <table className="tabela">
          <caption className="sr-only">Fatores por kg reciclado e peso médio por item</caption>
          <thead>
            <tr><th>Lixeira</th><th>CO₂ evitado (kg por kg)</th><th>Energia (kWh por kg)</th><th>Água (L por kg)</th><th>Peso médio por item</th><th>Observação</th></tr>
          </thead>
          <tbody>
            {CATEGORIAS.map((c) => {
              const f = FATORES[c.name];
              return (
                <tr key={c.name}>
                  <td><Selo l={c} curto /></td>
                  <td>{br(f.co2, 1)}</td><td>{br(f.kwh, 2)}</td><td>{br(f.agua, 0)}</td><td>{f.peso} g</td>
                  <td className="muted">{f.nota}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Descarte especial (pilhas, eletrônicos, lâmpadas) não entra na conta: o ganho dele é não contaminar o solo e a
        água, e isso não cabe num número por kg. As comparações (km de carro, dias de uma casa, banhos) usam 0,12 kg de
        CO₂ por km, 5,5 kWh por dia e 72 L por banho de 8 minutos. Incerteza: considere que o valor real pode ser
        metade ou o dobro.
      </p>

      <h2 className="subtitulo" id="limites">Quanto acerta e onde erra</h2>
      <p>Medido em fotos que o modelo não viu no treino (detalhes por lixeira em <a href="/modelo/">Sobre o modelo</a>):</p>
      <ul>
        {ACERTO.map((a) => <li key={a.onde}>{a.onde}: <b>{a.valor}</b></li>)}
      </ul>
      <p><b>Erros que já sabemos:</b></p>
      <ul>
        <li>Confunde <b>vidro com plástico transparente</b> (garrafa, copo).</li>
        <li><b>Não vê</b> cacos pequenos de vidro nem bitucas de cigarro.</li>
        <li>Erra mais em <b>pilhas de lixo misturado</b> do que em um objeto por foto.</li>
        <li>Não sabe se o papel está <b>engordurado</b> nem se o pote está <b>limpo</b>: isso é com você.</li>
        <li>O <b>Descarte especial</b> só aparece para eletrônicos que ele reconhece pelo nome (celular, notebook, teclado,
          mouse, controle). Pilhas, lâmpadas e remédios: procure em <a href="/onde-jogar/">Onde jogar?</a>.</li>
      </ul>
      <p>
        Por isso, quando a certeza é baixa, o cartão diz <b>&quot;Não tenho certeza&quot;</b>. Na dúvida, não jogue no
        reciclável: um item errado pode estragar o lote inteiro de uma cooperativa.
      </p>

      <h2 className="subtitulo">Apoio, não substituto</h2>
      <p>
        O V.E.R.D.E. ajuda a separar em casa, na escola e no trabalho. Ele <b>não substitui catadores e cooperativas</b>,
        que fazem a triagem de verdade, e não deve ser usado para fiscalizar ou punir ninguém.
      </p>

      <h2 className="subtitulo">Ajude a melhorar</h2>
      <p>
        Responda a <a href="/pesquisa/">pesquisa com quem vai usar</a> (uns 10 minutos, sem nome nem e-mail). As
        decisões que dependem dela foram escritas antes da primeira resposta.
      </p>
    </article>
  );
}
