import { apiClient } from './client';

export interface MaintenanceStatus {
  in_maintenance: boolean;
  maintenance_message: string;
  updated_at?: string | null;
}

export async function getMaintenanceStatus(): Promise<MaintenanceStatus> {
  const { data } = await apiClient.get<MaintenanceStatus>('/system/maintenance');
  return {
    in_maintenance: Boolean(data?.in_maintenance),
    maintenance_message:
      typeof data?.maintenance_message === 'string' && data.maintenance_message.trim().length > 0
        ? data.maintenance_message
        : 'In Maintenance',
    updated_at: data?.updated_at ?? null,
  };
}

export async function updateMaintenanceStatus(
  inMaintenance: boolean,
  maintenanceMessage?: string
): Promise<MaintenanceStatus> {
  const payload: { in_maintenance: boolean; maintenance_message?: string } = {
    in_maintenance: inMaintenance,
  };
  if (typeof maintenanceMessage === 'string' && maintenanceMessage.trim().length >= 3) {
    payload.maintenance_message = maintenanceMessage.trim();
  }

  const { data } = await apiClient.patch<MaintenanceStatus>('/system/maintenance', payload);
  return {
    in_maintenance: Boolean(data?.in_maintenance),
    maintenance_message:
      typeof data?.maintenance_message === 'string' && data.maintenance_message.trim().length > 0
        ? data.maintenance_message
        : 'In Maintenance',
    updated_at: data?.updated_at ?? null,
  };
}