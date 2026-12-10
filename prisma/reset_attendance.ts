import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function resetAttendance() {
  const result = await prisma.attendance.deleteMany({});
  console.log('RESET ATTENDANCE COUNT:', result.count);
}

resetAttendance()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
