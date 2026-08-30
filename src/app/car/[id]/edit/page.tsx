"use client";

import { useParams } from "next/navigation";
import { CarForm } from "@/components/CarForm";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { CarIcon } from "@/components/ui/Icons";
import { useVault } from "@/lib/store/vault";

export default function EditCarPage() {
  const { id } = useParams<{ id: string }>();
  const data = useVault((s) => s.data);
  const hydrated = useVault((s) => s.hydrated);
  const vehicle = data.vehicles.find((v) => v.id === id && !v.deleted_at);

  if (!hydrated) return null;
  if (!vehicle) {
    return (
      <div>
        <PageHeader title="Edit" back />
        <EmptyState
          icon={<CarIcon size={30} />}
          title="Car not found"
          message="It may have been deleted."
          actionLabel="Back to collection"
          actionHref="/collection"
        />
      </div>
    );
  }
  return (
    <div>
      <PageHeader title={`Edit ${vehicle.model_name}`} back />
      <CarForm vehicle={vehicle} />
    </div>
  );
}
