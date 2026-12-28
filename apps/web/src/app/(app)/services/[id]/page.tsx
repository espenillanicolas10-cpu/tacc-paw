import { ServiceDetailWorkspace } from '@/components/scheduling/ServiceDetailWorkspace';

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ServiceDetailWorkspace serviceId={id} />;
}
