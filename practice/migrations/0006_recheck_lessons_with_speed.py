from django.db import migrations


def recheck(apps, schema_editor):
    """Darslar endi tezlik maqsadiga yetganda tugallanadi: eski natijalarni shu qoida bo'yicha
    qayta baholaymiz. Eng yaxshi tezlik va aniqlik alohida saqlangan, shuning uchun ikkalasi
    ham maqsadga yetgan bo'lsa dars tugallangan qoladi."""
    from practice import lessons

    LessonProgress = apps.get_model("practice", "LessonProgress")
    for row in LessonProgress.objects.filter(completed=True):
        if not (0 <= row.level < lessons.lesson_count(row.lang)):
            continue
        lesson = lessons.curriculum(row.lang)["lessons"][row.level]
        if not lesson["target"]:
            continue  # ko'rsatma va o'yinlar o'zgarmaydi
        stars = lessons.lesson_stars(row.lang, row.level, row.best_wpm, row.best_accuracy)
        if stars != row.stars or stars == 0:
            row.stars = stars
            row.completed = stars > 0
            row.save(update_fields=["stars", "completed"])


class Migration(migrations.Migration):

    dependencies = [
        ("practice", "0005_reset_lesson_progress_again"),
    ]

    operations = [
        migrations.RunPython(recheck, migrations.RunPython.noop),
    ]
