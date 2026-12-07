export default function Privacidade() {
  return (
    <article className="texto">
      <h1 className="titulo">Privacidade</h1>
      <p className="muted">Versão inicial, a revisar. Escrita em linguagem simples, com base na LGPD (Lei 13.709/2018).</p>

      <h2 className="subtitulo">A sua foto</h2>
      <ul>
        <li>A foto vai para o servidor do V.E.R.D.E. só para achar os itens e volta com o resultado. No site público,
          <b>ela não é guardada</b> (a coleta de casos para revisão vem desligada lá).</li>
        <li>No aplicativo para Windows, tudo fica no seu computador.</li>
      </ul>

      <h2 className="subtitulo">O que você registra</h2>
      <ul>
        <li>Ao tocar em <b>Registrar</b>, entram no histórico só o nome do item, a lixeira, a certeza, o peso estimado e
          a hora. Nada de foto, nome, e-mail ou localização.</li>
      </ul>

      <h2 className="subtitulo">A doação de correções (opcional)</h2>
      <ul>
        <li><b>Desligada por padrão</b> e pedida de novo a cada foto. Base legal: o seu consentimento (art. 7º, I).</li>
        <li>Vai <b>só o recorte do objeto</b> que você corrigiu, sem a foto inteira e sem metadados (data, local,
          aparelho), mais a lixeira que o modelo achou e a que você escolheu.</li>
        <li>Finalidade: treinar o próximo modelo. Fica num conjunto <b>privado</b>; um modelo novo só entra no ar depois de
          uma pessoa aprovar.</li>
        <li><b>Ainda não há</b> um jeito de apagar uma doação pelo site nem um prazo de guarda definido. Até isso
          existir, se for importante para você, não doe.</li>
        <li><b>Crianças e adolescentes não devem doar</b> (art. 14). Em escolas, a doação deve ficar desligada e quem
          fotografa o resíduo é o professor.</li>
      </ul>

      <h2 className="subtitulo">Dúvidas</h2>
      <p>Abra uma Issue no repositório do projeto no GitHub.</p>
    </article>
  );
}
