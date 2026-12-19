// Lê o estado da impressora pelo Windows (fila do spooler e erros detectados)
// e traduz para algo simples: livre, imprimindo, sem-papel, erro ou desligada.
// Quando recebe o nome do documento, só olha o trabalho do próprio app.
const { execFile } = require('child_process');

// Win32_Printer.DetectedErrorState
const ERRO_DETECTADO = { 4: 'sem-papel', 6: 'erro', 7: 'erro', 8: 'erro', 9: 'desligada', 10: 'erro', 11: 'erro' };

// MSFT_PrintJob.JobStatus quando vem como número (bits).
const BITS = [
  [1, 'paused'], [2, 'error'], [4, 'deleting'], [8, 'spooling'], [16, 'printing'], [32, 'offline'],
  [64, 'paperout'], [128, 'printed'], [256, 'deleted'], [512, 'blocked'], [1024, 'userintervention'],
  [2048, 'restarted'], [4096, 'complete'], [8192, 'retained']
];

const SCRIPT = [
  "$ErrorActionPreference = 'SilentlyContinue'",
  '$n = $env:IF_IMPRESSORA',
  '$d = $env:IF_DOCUMENTO',
  '$todos = @(Get-PrintJob -PrinterName $n)',
  "if ($d) { $todos = @($todos | Where-Object { $_.DocumentName -eq $d }) }",
  '$j = @($todos | ForEach-Object { [string]$_.JobStatus })',
  '$p = Get-CimInstance Win32_Printer | Where-Object { $_.Name -eq $n } | Select-Object -First 1',
  "[pscustomobject]@{ achou = [bool]$p; trabalhos = [object[]]$j; status = [int]$p.PrinterStatus; erro = [int]$p.DetectedErrorState; offline = [bool]$p.WorkOffline } | ConvertTo-Json -Compress -Depth 3"
].join('; ');

function textoStatus(t) {
  const s = String(t == null ? '' : t).trim();
  if (/^\d+$/.test(s)) {
    const n = parseInt(s, 10);
    return BITS.filter(([b]) => n & b).map(([, nome]) => nome).join(', ') || 'normal';
  }
  return s.toLowerCase();
}

function listaTrabalhos(bruto) {
  let t = bruto;
  if (t == null) return [];
  if (!Array.isArray(t) && typeof t === 'object' && Array.isArray(t.value)) t = t.value; // PowerShell 5.1
  if (!Array.isArray(t)) t = [t];
  return t.map(textoStatus);
}

// Trabalho que já terminou ou está sumindo não conta mais como pendente.
function terminado(t) {
  return /printed|complete|deleted|deleting|retained/.test(t) && !/printing|spooling|error|paperout|userintervention|blocked/.test(t);
}

function interpretar(bruto) {
  // Se a consulta ao Windows falhou no meio, a impressora "some" por um instante.
  // Isso não quer dizer que ela desligou: o app trata como leitura que não deu certo.
  if (!bruto || !bruto.achou) {
    return { estado: 'desconhecido', temTrabalho: false, mensagem: 'O Windows não respondeu sobre a impressora.', detalhe: 'achou=false' };
  }
  const todos = listaTrabalhos(bruto.trabalhos);
  const textos = todos.filter((t) => !terminado(t));
  const temTrabalho = textos.length > 0;
  const tem = (palavra) => textos.some((t) => t.includes(palavra));
  // A própria folha do app está parada com problema na fila do Windows?
  const trabalhoComErro = ['paperout', 'error', 'userintervention', 'blocked', 'offline'].some(tem);
  const r = interpretarEstado(bruto, textos, temTrabalho, tem);
  r.trabalhoComErro = trabalhoComErro;
  r.detalhe = 'status=' + bruto.status + ' erro=' + bruto.erro + ' offline=' + !!bruto.offline + ' trabalhos=[' + todos.join(' | ') + ']';
  return r;
}

function interpretarEstado(bruto, textos, temTrabalho, tem) {
  if (tem('paperout') || ERRO_DETECTADO[bruto.erro] === 'sem-papel') {
    return { estado: 'sem-papel', temTrabalho, mensagem: 'A impressora está sem papel.' };
  }
  if (bruto.offline || bruto.status === 7 || ERRO_DETECTADO[bruto.erro] === 'desligada' || tem('offline')) {
    return { estado: 'desligada', temTrabalho, mensagem: 'A impressora parece desligada ou desconectada.' };
  }
  if (tem('error') || tem('userintervention') || tem('blocked') || ERRO_DETECTADO[bruto.erro] === 'erro') {
    return { estado: 'erro', temTrabalho, mensagem: 'A impressora precisa de atenção (papel preso, tampa aberta, tinta ou papel).' };
  }
  if (tem('paused')) {
    return { estado: 'erro', temTrabalho, mensagem: 'A fila da impressora está pausada no Windows.' };
  }
  return { estado: temTrabalho ? 'imprimindo' : 'livre', temTrabalho, mensagem: '' };
}

// Uma consulta por vez: se outra parte do app perguntar enquanto o PowerShell roda, recebe a mesma resposta.
const emAndamento = new Map();

function consultar(nomeImpressora, documento) {
  if (process.platform !== 'win32' || !nomeImpressora) {
    return Promise.resolve({ estado: 'livre', temTrabalho: false, mensagem: '', suportado: false });
  }
  const chave = nomeImpressora + '\u0000' + (documento || '');
  if (emAndamento.has(chave)) return emAndamento.get(chave);
  const p = new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT], {
      timeout: 30000, windowsHide: true,
      env: Object.assign({}, process.env, { IF_IMPRESSORA: nomeImpressora, IF_DOCUMENTO: documento || '' })
    }, (erro, saida) => {
      if (erro) {
        resolve({ estado: 'desconhecido', temTrabalho: false, mensagem: 'Não deu para ler o estado da impressora.', suportado: true });
        return;
      }
      let bruto = null;
      try { bruto = JSON.parse(String(saida).trim()); } catch (e) { bruto = null; }
      if (!bruto) {
        resolve({ estado: 'desconhecido', temTrabalho: false, mensagem: 'Não deu para ler o estado da impressora.', suportado: true });
        return;
      }
      resolve(Object.assign(interpretar(bruto), { suportado: true }));
    });
  }).finally(() => emAndamento.delete(chave));
  emAndamento.set(chave, p);
  return p;
}

// Tira da fila do Windows a folha do app que ficou parada (por exemplo, quando acabou o papel),
// para mandá-la de novo do começo.
const SCRIPT_CANCELAR = [
  "$ErrorActionPreference = 'SilentlyContinue'",
  "Get-PrintJob -PrinterName $env:IF_IMPRESSORA | Where-Object { $_.DocumentName -eq $env:IF_DOCUMENTO } | Remove-PrintJob",
  "Start-Sleep -Milliseconds 800",
  "$resta = @(Get-PrintJob -PrinterName $env:IF_IMPRESSORA | Where-Object { $_.DocumentName -eq $env:IF_DOCUMENTO }).Count",
  "Write-Output $resta"
].join('; ');

function cancelar(nomeImpressora, documento) {
  if (process.platform !== 'win32' || !nomeImpressora || !documento) return Promise.resolve(true);
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT_CANCELAR], {
      timeout: 20000, windowsHide: true,
      env: Object.assign({}, process.env, { IF_IMPRESSORA: nomeImpressora, IF_DOCUMENTO: documento })
    }, (erro, saida) => resolve(!erro && String(saida).trim() === '0'));
  });
}

// Tira da fila do Windows TODAS as folhas que o app mandou (nome "ImpressaoFacil-..."), em todas as impressoras.
// Usado ao abrir, ao atualizar, ao fechar, em "Novo pedido" e em "Imprimir tudo de novo", para nenhuma folha
// antiga ficar presa na Epson segurando as novas. Folhas de outros programas (Corel, Word…) não são tocadas.
const SCRIPT_LIMPAR = [
  "$ErrorActionPreference = 'SilentlyContinue'",
  "$nomes = @(Get-Printer | ForEach-Object { $_.Name })",
  "if ($env:IF_IMPRESSORA) { $nomes = @($env:IF_IMPRESSORA) }",
  "$tirou = 0",
  "foreach ($n in $nomes) { $js = @(Get-PrintJob -PrinterName $n | Where-Object { $_.DocumentName -like 'ImpressaoFacil-*' }); foreach ($j in $js) { Remove-PrintJob -InputObject $j; $tirou++ } }",
  "Start-Sleep -Milliseconds 800",
  "$resta = 0",
  "foreach ($n in $nomes) { $resta += @(Get-PrintJob -PrinterName $n | Where-Object { $_.DocumentName -like 'ImpressaoFacil-*' }).Count }",
  "Write-Output ([string]$tirou + '|' + [string]$resta)"
].join('; ');

function limparDoApp(nomeImpressora) {
  if (process.platform !== 'win32') return Promise.resolve({ tirou: 0, resta: 0 });
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT_LIMPAR], {
      timeout: 30000, windowsHide: true,
      env: Object.assign({}, process.env, { IF_IMPRESSORA: nomeImpressora || '' })
    }, (erro, saida) => {
      const m = /(\d+)\|(\d+)/.exec(String(saida || ''));
      resolve(m ? { tirou: Number(m[1]), resta: Number(m[2]) } : { tirou: 0, resta: 0, falhou: true });
    });
  });
}

module.exports = { interpretar, consultar, textoStatus, cancelar, limparDoApp };
