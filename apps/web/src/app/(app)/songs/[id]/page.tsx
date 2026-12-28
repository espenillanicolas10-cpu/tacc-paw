import { SongDetailWorkspace } from '@/components/music/SongDetailWorkspace';

export default async function SongDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ key?: string }>;
}) {
  const { id } = await params;
  const { key } = await searchParams;
  return <SongDetailWorkspace songId={id} initialKey={key} />;
}
