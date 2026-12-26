import { FileText, Image as ImageIcon, FileSpreadsheet } from 'lucide-react';
import { getFileTypeMeta } from '../utils/format';

export default function FileIconBadge({ extension, size = 'md' }) {
  const meta = getFileTypeMeta(extension);
  const ext = String(extension || '').toLowerCase();
  const isImage = ['png', 'jpg', 'jpeg'].includes(ext);
  const isDoc = ext === 'docx';

  const box = size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-12 w-12 rounded-xl' : 'h-10 w-10 rounded-lg';
  const icon = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';

  const Icon = isImage ? ImageIcon : isDoc ? FileSpreadsheet : FileText;

  return (
    <div
      className={`${box} ${meta.bg} ${meta.color} border ${meta.border} flex shrink-0 items-center justify-center`}
      title={meta.label}
    >
      <Icon className={icon} />
    </div>
  );
}
