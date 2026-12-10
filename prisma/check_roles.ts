import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkUserRoles() {
  const users = await prisma.user.findMany();
  for (const u of users) {
    const userRoles = await prisma.$queryRaw`
      SELECT ur.*, r.name as role_name 
      FROM user_roles ur 
      JOIN roles r ON ur."roleId" = r.id 
      WHERE ur."userId" = ${u.id}
    `;
    console.log(`User: ${u.email} (${u.firstName} ${u.lastName}) | Roles:`, userRoles);
  }
}

checkUserRoles()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
