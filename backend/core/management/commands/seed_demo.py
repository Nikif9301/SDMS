from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model

User = get_user_model()

DEMO_USERS = [
    {
        "email": "demo_admin@filepilot.local",
        "password": "Demo1234!",
        "first_name": "Demo",
        "last_name": "Admin",
        "role": User.ROLE_ADMIN,
        "skip_mfa": True,
    },
    {
        "email": "alice_mgr@filepilot.local",
        "password": "Demo1234!",
        "first_name": "Alice",
        "last_name": "Manager",
        "role": User.ROLE_MANAGER,
        "skip_mfa": True,
    },
    {
        "email": "bob_eng@filepilot.local",
        "password": "Demo1234!",
        "first_name": "Bob",
        "last_name": "Engineer",
        "role": User.ROLE_ENGINEER,
        "skip_mfa": True,
    },
    {
        "email": "carol_eng@filepilot.local",
        "password": "Demo1234!",
        "first_name": "Carol",
        "last_name": "Engineer",
        "role": User.ROLE_ENGINEER,
        "skip_mfa": True,
    },
]


class Command(BaseCommand):
    help = "Create demo accounts for testing (skip_mfa=True, no OTP required)"

    def handle(self, *args, **options):
        created = 0
        updated = 0

        for data in DEMO_USERS:
            user, is_new = User.objects.get_or_create(
                email=data["email"],
                defaults={
                    "username": data["email"],
                    "first_name": data["first_name"],
                    "last_name": data["last_name"],
                    "role": data["role"],
                    "skip_mfa": data["skip_mfa"],
                    "is_active": True,
                },
            )

            if is_new:
                user.set_password(data["password"])
                user.save()
                created += 1
                self.stdout.write(self.style.SUCCESS(f"  Created  {data['email']} ({data['role']})"))
            else:
                # Ensure password and skip_mfa are up to date
                user.set_password(data["password"])
                user.skip_mfa = data["skip_mfa"]
                user.role = data["role"]
                user.is_active = True
                user.save()
                updated += 1
                self.stdout.write(f"  Updated  {data['email']} ({data['role']})")

        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS(
            f"Done — {created} created, {updated} updated."
        ))
        self.stdout.write("")
        self.stdout.write("Login credentials (no OTP required):")
        for data in DEMO_USERS:
            self.stdout.write(f"  {data['email']}  /  {data['password']}  [{data['role']}]")
