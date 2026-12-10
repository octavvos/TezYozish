from django.db import migrations


def reset_progress(apps, schema_editor):
    # Darslar ro'yxati qayta tuzildi: eski dars raqamlari yangilariga mos kelmaydi
    apps.get_model("practice", "LessonProgress").objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ("practice", "0003_lesson_rewrite"),
    ]

    operations = [
        migrations.RunPython(reset_progress, migrations.RunPython.noop),
    ]
