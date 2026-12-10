import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function updateEmployee() {
  const employees = await prisma.employee.findMany();
  console.log('CURRENT EMPLOYEES:', JSON.stringify(employees, null, 2));

  for (const emp of employees) {
    await prisma.employee.update({
      where: { id: emp.id },
      data: {
        firstName: 'Rekha',
        lastName: '',
      },
    });
  }

  const updated = await prisma.employee.findMany();
  console.log('UPDATED EMPLOYEES:', JSON.stringify(updated, null, 2));
}

updateEmployee()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
