import "dotenv/config";
import {
  studentNotificationsService,
  type StudentNotificationsSummary,
} from "../modules/notifications/student-notifications.service.js";
import type { ExpoPushTransport } from "../modules/notifications/expo-push.service.js";

export async function processStudentNotifications(options?: {
  now?: Date;
  expo?: ExpoPushTransport;
  skipReceipts?: boolean;
}): Promise<StudentNotificationsSummary> {
  const summary = await studentNotificationsService.run(options);
  console.log("Student notifications job", summary);
  return summary;
}

if (require.main === module) {
  processStudentNotifications()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
