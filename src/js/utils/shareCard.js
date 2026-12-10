/**
 * Binge Sync - Shareable Top 5 Image Card Generator
 * Draws a 1080x1350 (Instagram / WhatsApp ready) PNG card on an offscreen canvas.
 */

export async function generateTop5ShareCard({ username, displayName, items }) {
  const top5 = (items || []).slice(0, 5);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1350);
  bgGrad.addColorStop(0, '#0b0d11');
  bgGrad.addColorStop(0.5, '#161324');
  bgGrad.addColorStop(1, '#0b0d11');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1080, 1350);

  // Ambient glow
  const glow = ctx.createRadialGradient(220, 160, 20, 220, 160, 520);
  glow.addColorStop(0, 'rgba(255, 51, 102, 0.28)');
  glow.addColorStop(1, 'rgba(255, 51, 102, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 1350);

  // BingeSync Logo
  ctx.font = 'bold 58px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Binge', 80, 130);
  const bingeWidth = ctx.measureText('Binge').width;
  ctx.fillStyle = '#ff3366';
  ctx.fillText('Sync', 80 + bingeWidth, 130);

  // Header
  ctx.font = '600 42px sans-serif';
  ctx.fillStyle = '#f4f6fb';
  ctx.fillText(`${displayName || username}'s Top 5`, 80, 220);

  ctx.font = '400 28px sans-serif';
  ctx.fillStyle = '#9ca3b8';
  ctx.fillText(`@${username}  •  Binge it. Track it. Sync it.`, 80, 268);

  // Top 5 rows
  let y = 340;
  top5.forEach((item, idx) => {
    // Card background
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(80, y, 920, 155, 24);
    ctx.fill();
    ctx.stroke();

    // Rank badge
    ctx.fillStyle = '#ff3366';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(`#${idx + 1}`, 115, y + 92);

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    const titleText = item.title.length > 30 ? item.title.slice(0, 29) + '…' : item.title;
    ctx.fillText(titleText, 210, y + 72);

    // Meta
    ctx.fillStyle = '#9ca3b8';
    ctx.font = '400 24px sans-serif';
    const typeLabel = String(item.type || '').toUpperCase();
    ctx.fillText(`${typeLabel}${item.year ? `  •  ${item.year}` : ''}`, 210, y + 115);

    // Rating
    if (item.rating) {
      ctx.fillStyle = '#ffd43b';
      ctx.font = 'bold 34px sans-serif';
      const ratingStr = `★ ${item.rating}`;
      const rw = ctx.measureText(ratingStr).width;
      ctx.fillText(ratingStr, 960 - rw, y + 92);
    }

    y += 180;
  });

  // Footer
  ctx.fillStyle = '#676e85';
  ctx.font = '400 24px sans-serif';
  ctx.fillText('Generated with Binge Sync', 80, 1285);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
