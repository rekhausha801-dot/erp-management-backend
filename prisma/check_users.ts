import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function showUsers() {
  const users = await prisma.user.findMany();
  const employees = await prisma.employee.findMany();
  const companies = await prisma.company.findMany();

  console.log('--- ALL USERS ---');
  users.forEach((u) => {
    console.log(`User ID: ${u.id} | Email: ${u.email} | Name: ${u.firstName} ${u.lastName}`);
  });

  console.log('\n--- ALL EMPLOYEES ---');
  employees.forEach((e) => {
    console.log(`Emp ID: ${e.id} | UserID: ${e.userId} | Name: ${e.firstName} ${e.lastName} | Code: ${e.employeeCode} | Email: ${e.email}`);
  });

  console.log('\n--- ALL COMPANIES ---');
  companies.forEach((c) => {
    console.log(`Company: ${c.name} (${c.id})`);
  });
}

showUsers()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
