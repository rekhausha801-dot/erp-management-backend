import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function addRecord() {
  const employee = await prisma.employee.findFirst();
  if (!employee) throw new Error('No employee found');

  const now = new Date();
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

  const record = await prisma.attendance.upsert({
    where: {
      employeeId_date: {
        employeeId: employee.id,
        date: today,
      },
    },
    update: {
      checkIn: now,
      status: 'PRESENT',
      notes: 'Active Attendance',
    },
    create: {
      companyId: employee.companyId,
      employeeId: employee.id,
      date: today,
      checkIn: now,
      status: 'PRESENT',
      notes: 'Active Attendance',
      location: 'Web Portal',
    },
  });

  console.log('RECORD INSERTED:', JSON.stringify(record, null, 2));
}

addRecord()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
