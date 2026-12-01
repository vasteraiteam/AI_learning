import { useCallback, useEffect, useState } from 'react'

type FileItem = { id: string; name: string; size: number }
export function Attachments({ kind, id, writable, label }: { kind: 'assignments' | 'submissions'; id: string; writable: boolean; label: (zh: string, en: string) => string }) {
  const [files, setFiles] = useState<FileItem[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const path = `/api/v1/${kind}/${encodeURIComponent(id)}/attachments`
  const headers = useCallback(() => ({ Authorization: `Bearer ${sessionStorage.getItem('ailo.collaboration.token') || ''}` }), [])
  const load = useCallback(async () => {
    const res = await fetch(path, { headers: headers() })
    if (!res.ok) throw new Error('load failed')
    setFiles(await res.json() as FileItem[])
  }, [path, headers])
  useEffect(() => { setFiles([]); void load().catch(() => setError(label('无法加载附件。', 'Could not load attachments.'))) }, [load, label])
  return <div className="collab-attachments"><strong>{label('附件', 'Attachments')}</strong>
    {error && <p role="alert">{error}</p>}
    {files.map(file => <div key={file.id}><button type="button" className="btn" disabled={busy} onClick={async () => {
      setBusy(true); setError('')
      try { const res = await fetch(path + '/' + file.id, { headers: headers() }); if (!res.ok) throw new Error(); const url = URL.createObjectURL(await res.blob()); const link = document.createElement('a'); link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000) } catch { setError(label('下载失败，请重试。', 'Download failed. Please try again.')) } finally { setBusy(false) }
    }}>{file.name} · {Math.ceil(file.size / 1024)} KB</button>{writable && <button type="button" className="btn plain" aria-label={label('删除附件：', 'Delete attachment: ') + file.name} disabled={busy} onClick={async () => {
      if (!window.confirm(label('确定删除这个附件？', 'Delete this attachment?'))) return
      setBusy(true); setError('')
      try { const res = await fetch(path + '/' + file.id, { method: 'DELETE', headers: headers() }); if (!res.ok) throw new Error(); await load() } catch { setError(label('删除失败，请重试。', 'Deletion failed. Please try again.')) } finally { setBusy(false) }
    }}>{label('删除', 'Delete')}</button>}</div>)}
    {writable && <label>{label('添加附件（每个不超过 5 MB，最多 5 个）', 'Add attachment (up to 5 MB each, 5 files maximum)')}<input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" disabled={busy || files.length >= 5} onChange={async event => {
      const input = event.currentTarget, file = input.files?.[0]; if (!file) return
      if (file.size > 5 * 1024 * 1024) { setError(label('附件不能超过 5 MB。', 'Files must be no larger than 5 MB.')); input.value = ''; return }
      setBusy(true); setError('')
      try { const res = await fetch(path, { method: 'POST', headers: { ...headers(), 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) }, body: file }); if (!res.ok) throw new Error(); await load() } catch { setError(label('上传失败，请检查文件格式或稍后重试。', 'Upload failed. Check the file format or try again.')) } finally { setBusy(false); input.value = '' }
    }} /></label>}
  </div>
}
