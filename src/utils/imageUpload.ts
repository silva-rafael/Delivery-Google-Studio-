const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB raw file limit
export const MAX_IMAGE_DATA_URL_LENGTH = 160_000;

export interface ProcessedProductImage {
  dataUrl: string;
  width: number;
  height: number;
  sizeKb: number;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler este arquivo de imagem.'));
    };

    img.src = objectUrl;
  });
}

function renderResizedJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): { dataUrl: string; width: number; height: number } {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a processamento de imagem.');
  }

  // Neutral white canvas backdrop prevents transparent PNG areas from turning black in JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return { dataUrl, width, height };
}

export async function processProductImageFile(
  file: File
): Promise<ProcessedProductImage> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Formato não suportado. Selecione uma foto JPG, PNG ou WebP.');
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('A imagem excede 15 MB. Escolha um arquivo menor.');
  }

  const img = await loadImageFromFile(file);

  const dimensionSteps = [720, 560, 440];
  const qualitySteps = [0.82, 0.72, 0.62, 0.5];

  for (const maxDim of dimensionSteps) {
    for (const quality of qualitySteps) {
      const rendered = renderResizedJpeg(img, maxDim, quality);
      if (rendered.dataUrl.length <= MAX_IMAGE_DATA_URL_LENGTH) {
        return {
          dataUrl: rendered.dataUrl,
          width: rendered.width,
          height: rendered.height,
          sizeKb: Math.max(1, Math.round((rendered.dataUrl.length * 3) / 4 / 1024)),
        };
      }
    }
  }

  throw new Error(
    'Não foi possível comprimir a imagem para o limite permitido. Tente outra foto.'
  );
}
