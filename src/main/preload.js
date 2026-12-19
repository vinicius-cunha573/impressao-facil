const { contextBridge, ipcRenderer, webUtils } = require('electron');

const chamar = (canal) => (...args) => ipcRenderer.invoke(canal, ...args);

contextBridge.exposeInMainWorld('api', {
  listar: chamar('biblioteca:listar'),
  criarPasta: chamar('biblioteca:criarPasta'),
  renomearPasta: chamar('biblioteca:renomearPasta'),
  excluirPasta: chamar('biblioteca:excluirPasta'),
  importar: chamar('biblioteca:importar'),
  removerFotos: chamar('biblioteca:removerFotos'),
  moverFotos: chamar('biblioteca:moverFotos'),
  salvarAjuste: chamar('biblioteca:salvarAjuste'),
  salvarForma: chamar('biblioteca:salvarForma'),
  salvarEdicao: chamar('biblioteca:salvarEdicao'),
  escolherArquivos: chamar('biblioteca:escolherArquivos'),
  abrirPastaDados: chamar('biblioteca:abrirPastaDados'),
  obterConfig: chamar('config:obter'),
  salvarConfig: chamar('config:salvar'),
  impressoras: chamar('impressora:listar'),
  estadoImpressora: chamar('impressora:estado'),
  imprimirFolha: chamar('impressora:imprimirFolha'),
  anotar: chamar('registro:anotar'),
  limparFilaApp: chamar('impressora:limparFilaApp'),
  testeLimpezas: chamar('teste:limpezas'),
  cancelarFolha: chamar('impressora:cancelarFolha'),
  versaoApp: chamar('atualizacao:versao'),
  procurarAtualizacao: chamar('atualizacao:procurar'),
  instalarAtualizacao: chamar('atualizacao:instalar'),
  reiniciarApp: chamar('atualizacao:reiniciar'),
  testeFolhaEmImagem: chamar('teste:folhaEmImagem'),
  lerPedido: chamar('pedido:ler'),
  salvarPedido: chamar('pedido:salvar'),
  pedidosAnteriores: chamar('historico:listar'),
  guardarPedidoAnterior: chamar('historico:adicionar'),
  fecharJanela: chamar('janela:fechar'),
  aoPedirFechar: (fn) => ipcRenderer.on('pedido-fechar', () => fn()),
  caminhoDoArquivo: (arquivo) => {
    try { return webUtils.getPathForFile(arquivo); } catch (e) { return ''; }
  }
});
