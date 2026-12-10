import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkDatabaseData() {
  const count = await prisma.attendance.count();
  const records = await prisma.attendance.findMany({
    take: 10,
    orderBy: { createdAt: 'desc' },
    include: {
      employee: {
        select: {
          employeeCode: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      company: {
        select: {
          name: true,
        },
      },
    },
  });

  console.log('=== TOTAL ATTENDANCE RECORDS IN POSTGRESQL ===', count);
  console.log('RECORDS:', JSON.stringify(records, null, 2));
}

checkDatabaseData()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
