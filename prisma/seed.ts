import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs'; // Ubah dari 'bcrypt' ke 'bcryptjs'

const prisma = new PrismaClient();

async function main() {
  // Hapus admin lama agar tidak duplicate email saat seeding ulang
  await prisma.admin.deleteMany({}); 

  // Hash password 'Admin123' menggunakan bcryptjs
  const hashedPassword = await bcrypt.hash('Admin123', 10);

  // Masukkan data admin ke MySQL Hostinger
  const admin = await prisma.admin.create({
    data: {
      email: 'admin@gmail.com',
      password: hashedPassword, 
    },
  });

  console.log('✅ Seeding ke MySQL Hostinger sukses!');
  console.log('Email login    :', admin.email);
  console.log('Password login :', 'Admin123');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });