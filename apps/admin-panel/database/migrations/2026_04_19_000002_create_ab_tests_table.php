<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ab_tests', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('campaign_id')->nullable();
            $table->text('hypothesis')->nullable();
            $table->text('variant_a');
            $table->text('variant_b');
            $table->string('status', 24)->default('draft');
            $table->unsignedInteger('impressions_a')->default(0);
            $table->unsignedInteger('impressions_b')->default(0);
            $table->unsignedInteger('conversions_a')->default(0);
            $table->unsignedInteger('conversions_b')->default(0);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ab_tests');
    }
};
