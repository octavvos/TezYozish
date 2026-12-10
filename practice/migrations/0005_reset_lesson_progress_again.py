from django.db import migrations


def reset_progress(apps, schema_editor):
    # Darslarga ko'rsatma va o'yinlar qo'shildi: dars raqamlari o'zgardi
    apps.get_model("practice", "LessonProgress").objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ("practice", "0004_reset_lesson_progress"),
    ]

    operations = [
        migrations.RunPython(reset_progress, migrations.RunPython.noop),
    ]
