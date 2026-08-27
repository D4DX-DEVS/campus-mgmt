import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  transportRouteService, 
  TransportRouteQueryParams, 
  CreateTransportRouteData 
} from '@/services/transportRouteService';
import { useToast } from './use-toast';

export const useTransportRoutes = (params?: TransportRouteQueryParams, enabled: boolean = true) => {
  return useQuery({
    queryKey: ['transportRoutes', params],
    queryFn: () => transportRouteService.getTransportRoutes(params),
    enabled,
    retry: (failureCount, error: any) => {
      const status = error?.response?.status;
      if (status === 401 || status === 403) {
        return false;
      }
      return failureCount < 3;
    },
  });
};

export const useTransportRoute = (id: string) => {
  return useQuery({
    queryKey: ['transportRoute', id],
    queryFn: () => transportRouteService.getTransportRoute(id),
    enabled: !!id
  });
};

export const useCreateTransportRoute = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: CreateTransportRouteData) => 
      transportRouteService.createTransportRoute(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transportRoutes'] });
      toast({
        title: 'Success',
        description: 'Transport route created successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while creating the transport route. Please try again.',
        variant: 'destructive',
      });
    }
  });
};

export const useUpdateTransportRoute = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CreateTransportRouteData> }) =>
      transportRouteService.updateTransportRoute(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transportRoutes'] });
      queryClient.invalidateQueries({ queryKey: ['transportRoute'] });
      toast({
        title: 'Success',
        description: 'Transport route updated successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while updating the transport route. Please try again.',
        variant: 'destructive',
      });
    }
  });
};

export const useDeleteTransportRoute = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (id: string) => transportRouteService.deleteTransportRoute(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transportRoutes'] });
      toast({
        title: 'Success',
        description: 'Transport route deleted successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while deleting the transport route. Please try again.',
        variant: 'destructive',
      });
    }
  });
};
