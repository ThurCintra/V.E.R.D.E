"use client";

/** Pedido de doação das correções: desligado por padrão, pedido de novo a cada foto, com o que acontece com o
 * recorte dito na própria tela (LGPD). Só aparece no site público com o Hugging Face configurado. */
export default function Doacao({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="doacao">
      <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ marginTop: 4 }} />
        <span>Doar as correções desta foto para ensinar o V.E.R.D.E. <span className="muted">(opcional, desligado por padrão)</span></span>
      </label>
      <details className="small muted">
        <summary>O que é enviado e para quê</summary>
        <ul>
          <li><b>Só o recorte do objeto</b> que você corrigiu, nunca a foto inteira, e sem metadados (data, local, aparelho).</li>
          <li>Junto vai a lixeira que o modelo achou e a que você escolheu. Nenhum dado seu (nome, e-mail, endereço).</li>
          <li>Vai para um conjunto <b>privado</b>, usado só para treinar o próximo modelo. Um novo modelo só entra no ar
            depois de uma pessoa aprovar.</li>
          <li><b>Ainda não dá para apagar uma doação pelo site</b>, e o prazo de guarda está sendo definido. Se isso
            importa para você, não marque.</li>
          <li>Crianças e adolescentes: não doem. Em escolas, a doação deve ficar desligada.</li>
        </ul>
        <a href="/privacidade/">Política de privacidade</a>
      </details>
    </div>
  );
}
