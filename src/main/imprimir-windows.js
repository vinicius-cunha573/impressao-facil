// Imprime uma folha pronta (imagem PNG do A4 inteiro) pelo sistema de impressão do Windows (WPF/XPS),
// escolhendo a qualidade da impressora a cada folha (Rascunho/Normal/Alta/Foto), sem mexer nas
// Preferências de impressão e sem precisar instalar a impressora de novo.
// A imagem é desenhada exatamente em 210 × 297 mm, então a folha sai no tamanho real.
const { execFile } = require('child_process');

// Ordem de preferência de qualidade do driver para cada qualidade do app.
const QUALIDADE_DRIVER = {
  normal: ['Normal', 'Draft', 'Automatic'],
  alta: ['High', 'Photographic', 'Normal'],
  maxima: ['Photographic', 'High', 'Normal']
};

const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName PresentationCore, PresentationFramework, WindowsBase, ReachFramework, System.Printing
  $nome = $env:IF_IMPRESSORA
  $servidor = New-Object System.Printing.LocalPrintServer
  $tipos = [System.Printing.EnumeratedPrintQueueTypes[]]@('Local', 'Connections')
  $fila = $servidor.GetPrintQueues($tipos) | Where-Object { $_.FullName -eq $nome -or $_.Name -eq $nome } | Select-Object -First 1
  if (-not $fila) { throw "IMPRESSORA-NAO-ENCONTRADA" }
  $base = $fila.UserPrintTicket
  if (-not $base) { $base = $fila.DefaultPrintTicket }
  $pedido = $base.Clone()
  $pedido.PageMediaSize = New-Object System.Printing.PageMediaSize([System.Printing.PageMediaSizeName]::ISOA4)
  $pedido.PageOrientation = [System.Printing.PageOrientation]::Portrait
  $pedido.CopyCount = 1
  $pedido.PageScalingFactor = 100
  $caps = $fila.GetPrintCapabilities($pedido)
  $disponiveis = @($caps.OutputQualityCapability | ForEach-Object { $_.ToString() })
  $escolhida = ''
  foreach ($q in ($env:IF_QUALIDADES -split ',')) {
    if ($disponiveis -contains $q) { $escolhida = $q; break }
  }
  if ($escolhida) { $pedido.OutputQuality = [System.Printing.OutputQuality]$escolhida }
  $valido = $fila.MergeAndValidatePrintTicket($base, $pedido).ValidatedPrintTicket

  $img = New-Object System.Windows.Media.Imaging.BitmapImage
  $img.BeginInit()
  $img.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
  $img.UriSource = New-Object System.Uri($env:IF_IMAGEM)
  $img.EndInit()
  # A4 em unidades do WPF (1/96 de polegada): 210 mm × 297 mm.
  $largura = 210 / 25.4 * 96
  $altura = 297 / 25.4 * 96
  $desenho = New-Object System.Windows.Media.DrawingVisual
  $ctx = $desenho.RenderOpen()
  $ctx.DrawImage($img, (New-Object System.Windows.Rect(0, 0, $largura, $altura)))
  $ctx.Close()

  $fila.CurrentJobSettings.Description = $env:IF_DOCUMENTO
  $escritor = [System.Printing.PrintQueue]::CreateXpsDocumentWriter($fila)
  $escritor.Write($desenho, $valido)
  Write-Output ("OK|" + $escolhida + "|" + ($disponiveis -join ','))
} catch {
  Write-Output ("ERRO|" + $_.Exception.Message)
  exit 2
}
`;

function imprimirImagem(caminhoPng, impressora, qualidade, documento) {
  const script = Buffer.from(SCRIPT, 'utf16le').toString('base64');
  const { pathToFileURL } = require('url');
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', script], {
      windowsHide: true, timeout: 120000,
      env: Object.assign({}, process.env, {
        IF_IMAGEM: pathToFileURL(caminhoPng).href,
        IF_IMPRESSORA: impressora,
        IF_QUALIDADES: (QUALIDADE_DRIVER[qualidade] || QUALIDADE_DRIVER.alta).join(','),
        IF_DOCUMENTO: documento
      })
    }, (erro, stdout) => {
      const linha = String(stdout || '').split(/\r?\n/).find((l) => /^(OK|ERRO)\|/.test(l)) || '';
      const partes = linha.split('|');
      if (partes[0] === 'OK') resolve({ sucesso: true, qualidadeDriver: partes[1] || '', disponiveis: partes[2] || '' });
      else resolve({ sucesso: false, motivo: partes[1] || (erro && erro.message) || 'sem resposta' });
    });
  });
}

module.exports = { imprimirImagem, QUALIDADE_DRIVER, SCRIPT };
