import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { schedulesApi } from "./schedulesApi";
import type {
  CreateCoursePayload,
  CreateSchedulePayload,
  ScheduleDetail,
  SchedulesListResponse,
  UpdateCoursePayload,
  UpdateSchedulePayload,
} from "./scheduleTypes";

export const scheduleKeys = {
  all: ["schedules"] as const,
  list: (userId: string | null | undefined) =>
    ["schedules", "list", userId ?? "guest"] as const,
  detail: (userId: string | null | undefined, scheduleId: string) =>
    ["schedules", "detail", userId ?? "guest", scheduleId] as const,
};

export function useSchedules() {
  const { isSignedIn, user } = useAuthSession();
  return useQuery<SchedulesListResponse>({
    queryKey: scheduleKeys.list(user?.id),
    queryFn: () => schedulesApi.list(),
    enabled: isSignedIn,
    staleTime: 60_000,
  });
}

export function useScheduleDetail(scheduleId: string | null | undefined) {
  const { isSignedIn, user } = useAuthSession();
  return useQuery<ScheduleDetail>({
    queryKey: scheduleKeys.detail(user?.id, scheduleId ?? ""),
    queryFn: () => schedulesApi.getOne(scheduleId!),
    enabled: isSignedIn && Boolean(scheduleId),
    staleTime: 60_000,
  });
}

/**
 * Convenience hook used by Campus Calendar (`/campus/calendar`) to overlay the
 * signed-in student's active semester classes without disrupting public users.
 */
export function useActiveSchedule() {
  const query = useSchedules();
  return {
    ...query,
    activeSchedule: query.data?.activeSchedule ?? null,
  };
}

function syncScheduleIntoCache(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string | null | undefined,
  schedule: ScheduleDetail,
) {
  queryClient.setQueryData(scheduleKeys.detail(userId, schedule.id), schedule);
  queryClient.invalidateQueries({ queryKey: scheduleKeys.list(userId) });
}

function syncActiveScheduleSwitchIntoCache(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string | null | undefined,
  schedule: ScheduleDetail,
) {
  if (schedule.isActive) {
    // Immediately mark any other cached schedule detail entries inactive so
    // switching to a past semester never flashes stale editable controls.
    queryClient.setQueriesData<ScheduleDetail>(
      { queryKey: ["schedules", "detail", userId ?? "guest"] },
      (prev) =>
        prev && prev.id !== schedule.id && prev.isActive
          ? { ...prev, isActive: false }
          : prev,
    );
  }
  queryClient.setQueryData(scheduleKeys.detail(userId, schedule.id), schedule);
  queryClient.invalidateQueries({ queryKey: scheduleKeys.all });
}

export function useCreateSchedule() {
  const queryClient = useQueryClient();
  const { user } = useAuthSession();

  return useMutation({
    mutationFn: (payload: CreateSchedulePayload) =>
      schedulesApi.createSchedule(payload),
    onSuccess: (schedule) => {
      syncActiveScheduleSwitchIntoCache(queryClient, user?.id, schedule);
    },
  });
}

export function useUpdateSchedule() {
  const queryClient = useQueryClient();
  const { user } = useAuthSession();

  return useMutation({
    mutationFn: ({
      scheduleId,
      payload,
    }: {
      scheduleId: string;
      payload: UpdateSchedulePayload;
    }) => schedulesApi.updateSchedule(scheduleId, payload),
    onSuccess: (schedule) => {
      syncActiveScheduleSwitchIntoCache(queryClient, user?.id, schedule);
    },
  });
}

export function useDeleteSchedule() {
  const queryClient = useQueryClient();
  const { user } = useAuthSession();

  return useMutation({
    mutationFn: (scheduleId: string) => schedulesApi.deleteSchedule(scheduleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: scheduleKeys.all });
      queryClient.invalidateQueries({ queryKey: scheduleKeys.list(user?.id) });
    },
  });
}

export function useCreateCourse() {
  const queryClient = useQueryClient();
  const { user } = useAuthSession();

  return useMutation({
    mutationFn: ({
      scheduleId,
      payload,
    }: {
      scheduleId: string;
      payload: CreateCoursePayload;
    }) => schedulesApi.createCourse(scheduleId, payload),
    onSuccess: ({ schedule }) => {
      syncScheduleIntoCache(queryClient, user?.id, schedule);
    },
  });
}

export function useUpdateCourse() {
  const queryClient = useQueryClient();
  const { user } = useAuthSession();

  return useMutation({
    mutationFn: ({
      scheduleId,
      courseId,
      payload,
    }: {
      scheduleId: string;
      courseId: string;
      payload: UpdateCoursePayload;
    }) => schedulesApi.updateCourse(scheduleId, courseId, payload),
    onSuccess: ({ schedule }) => {
      syncScheduleIntoCache(queryClient, user?.id, schedule);
    },
  });
}

export function useDeleteCourse() {
  const queryClient = useQueryClient();
  const { user } = useAuthSession();

  return useMutation({
    mutationFn: ({
      scheduleId,
      courseId,
    }: {
      scheduleId: string;
      courseId: string;
    }) => schedulesApi.deleteCourse(scheduleId, courseId),
    onSuccess: ({ schedule }) => {
      syncScheduleIntoCache(queryClient, user?.id, schedule);
    },
  });
}
