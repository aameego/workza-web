import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  assignAsset,
  createAsset,
  getAssets,
  getMyAssets,
  markAssetObsolete,
  returnAsset,
  updateAsset,
  type AssetInput,
} from "../services/assetService";

export const ASSETS_KEY = "assets" as const;

export const useAssets = (enabled = true) => useQuery({ queryKey: [ASSETS_KEY, "all"], queryFn: getAssets, enabled });
export const useMyAssets = (enabled = true) => useQuery({ queryKey: [ASSETS_KEY, "my"], queryFn: getMyAssets, enabled });

const useAssetMutation = <V,>(fn: (vars: V) => Promise<unknown>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: [ASSETS_KEY] }) });
};

export const useSaveAsset = () =>
  useAssetMutation(({ id, input }: { id?: string; input: AssetInput }) => (id ? updateAsset(id, input) : createAsset(input)));
export const useAssignAsset = () =>
  useAssetMutation(({ id, employeeId, notes }: { id: string; employeeId: string; notes: string }) => assignAsset(id, employeeId, notes));
export const useReturnAsset = () =>
  useAssetMutation(({ id, condition, reason, images }: { id: string; condition: string; reason: string; images: File[] }) =>
    returnAsset(id, condition, reason, images),
  );
export const useMarkObsolete = () => useAssetMutation((id: string) => markAssetObsolete(id));
