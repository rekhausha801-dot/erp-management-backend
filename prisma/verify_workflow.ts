import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function verify() {
  const comp = await prisma.company.findFirst();
  if (!comp) throw new Error('No company found');

  const testEmail = `ramesh.kumar.${Date.now()}@universal.in`;
  const employeeCode = `EMP-TEST-${Date.now().toString().slice(-4)}`;

  console.log('Testing create employee with code:', employeeCode, 'and email:', testEmail);

  const res = await fetch('http://localhost:5000/api/v1/employees', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-company-id': comp.id,
    },
    body: JSON.stringify({
      employeeCode,
      firstName: 'Ramesh',
      lastName: 'Kumar',
      email: testEmail,
      phone: '+91 98765 43210',
      hireDate: '2026-11-28',
      gender: 'MALE',
      employeeType: 'FULL_TIME',
      status: 'ACTIVE',
      address: 'Chennai HQ',
    }),
  });

  const data = await res.json();
  console.log('EMPLOYEE CREATED RESPONSE:', JSON.stringify(data, null, 2));

  // Verify created user in postgres
  const user = await prisma.user.findFirst({
    where: { email: testEmail },
  });

  console.log('VERIFIED USER IN POSTGRESQL:', JSON.stringify({
    id: user?.id,
    email: user?.email,
    loginId: user?.loginId,
    mustChangePassword: user?.mustChangePassword,
    isActive: user?.isActive,
    hasPasswordHash: !!user?.password,
  }, null, 2));
}

verify()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
