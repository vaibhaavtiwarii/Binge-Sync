/**
 * Binge Sync - Export (JSON / CSV) & Import (MyAnimeList / Letterboxd)
 */

export function exportListAsJson(entries) {
  const blob = new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `binge-sync-list-${new Date().toISOString().slice(0, 10)}.json`);
}

export function exportListAsCsv(entries) {
  const headers = ['id', 'type', 'title', 'year', 'status', 'rating', 'progress', 'startedAt', 'finishedAt', 'notes'];
  const escapeCsv = (val) => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const rows = entries.map((e) => headers.map((h) => escapeCsv(e[h])).join(','));
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `binge-sync-list-${new Date().toISOString().slice(0, 10)}.csv`);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Parse a Letterboxd CSV or MyAnimeList XML/JSON export file into Binge Sync items.
 */
export function parseImportFile(filename, text) {
  const lower = filename.toLowerCase();

  if (lower.endsWith('.json')) {
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : [];
    return arr
      .filter((item) => item && item.title)
      .map((item, idx) => ({
        id: item.id || `import-${Date.now()}-${idx}`,
        externalId: String(item.externalId || item.id || idx),
        source: item.source || 'sample',
        type: item.type || 'movie',
        title: item.title,
        year: item.year ? Number(item.year) : null,
        coverUrl: item.coverUrl || '',
        status: item.status || 'completed',
        rating: item.rating ? Number(item.rating) : null,
        progress: Number(item.progress || 0),
        notes: item.notes || '',
      }));
  }

  if (lower.endsWith('.xml')) {
    const doc = new DOMParser().parseFromString(text, 'text/xml');
    const animeNodes = Array.from(doc.querySelectorAll('anime'));
    const statusMap = {
      Watching: 'watching',
      Completed: 'completed',
      'Plan to Watch': 'plan-to-watch',
      Dropped: 'dropped',
      'On-Hold': 'plan-to-watch',
    };
    return animeNodes.map((node) => {
      const malId = node.querySelector('series_animedb_id')?.textContent?.trim() || String(Math.random());
      const title = node.querySelector('series_title')?.textContent?.trim() || 'Untitled Anime';
      const statusRaw = node.querySelector('my_status')?.textContent?.trim() || 'Plan to Watch';
      const score = Number(node.querySelector('my_score')?.textContent?.trim() || 0);
      const watchedEps = Number(node.querySelector('my_watched_episodes')?.textContent?.trim() || 0);
      return {
        id: `anime-mal-${malId}`,
        externalId: malId,
        source: 'sample',
        type: 'anime',
        title,
        year: null,
        coverUrl: '',
        status: statusMap[statusRaw] || 'plan-to-watch',
        rating: score > 0 ? score : null,
        progress: watchedEps,
        notes: 'Imported from MyAnimeList',
      };
    });
  }

  if (lower.endsWith('.csv')) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return [];
    const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
    const nameIdx = headers.indexOf('name') !== -1 ? headers.indexOf('name') : headers.indexOf('title');
    const yearIdx = headers.indexOf('year');
    const ratingIdx = headers.indexOf('rating');
    const statusIdx = headers.indexOf('status');

    if (nameIdx === -1) return [];

    return lines.slice(1).map((line, idx) => {
      const cols = splitCsvLine(line);
      const title = cols[nameIdx] || 'Untitled';
      const year = yearIdx !== -1 && cols[yearIdx] ? Number(cols[yearIdx]) : null;
      let rating = ratingIdx !== -1 && cols[ratingIdx] ? Number(cols[ratingIdx]) : null;
      // Letterboxd uses 0.5-5 stars; convert to /10 if <= 5
      if (rating && rating <= 5 && headers.includes('letterboxd uri')) {
        rating = rating * 2;
      }
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
      return {
        id: `movie-imp-${slug}-${year || idx}`,
        externalId: `${slug}-${year || idx}`,
        source: 'sample',
        type: 'movie',
        title,
        year,
        coverUrl: '',
        status: statusIdx !== -1 && cols[statusIdx] ? cols[statusIdx] : 'completed',
        rating: rating || null,
        progress: 0,
        notes: 'Imported from CSV',
      };
    });
  }

  throw new Error('Unsupported file format. Use .json, .csv (Letterboxd), or .xml (MyAnimeList).');
}

function splitCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}
