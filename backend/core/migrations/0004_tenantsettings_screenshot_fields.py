from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0003_agentheartbeat"),
    ]

    operations = [
        migrations.AddField(
            model_name="tenantsettings",
            name="data_retention_days",
            field=models.PositiveIntegerField(default=30),
        ),
        migrations.AddField(
            model_name="tenantsettings",
            name="idle_timeout_seconds",
            field=models.PositiveIntegerField(default=300),
        ),
        migrations.AddField(
            model_name="tenantsettings",
            name="screenshot_interval_seconds",
            field=models.PositiveIntegerField(default=300),
        ),
        migrations.AddField(
            model_name="tenantsettings",
            name="screenshot_visibility",
            field=models.CharField(default="metrics_only", max_length=32),
        ),
        migrations.AddField(
            model_name="screenshot",
            name="app_name",
            field=models.CharField(blank=True, max_length=255),
        ),
        migrations.AddField(
            model_name="screenshot",
            name="window_title",
            field=models.CharField(blank=True, max_length=512),
        ),
    ]

