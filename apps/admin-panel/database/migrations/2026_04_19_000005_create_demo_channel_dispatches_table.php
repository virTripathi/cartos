<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('demo_channel_dispatches', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('demo_product_event_id')->nullable()->constrained('demo_product_events')->nullOnDelete();
            $table->string('campaign_id')->index();
            $table->string('channel', 32)->index();
            $table->string('recipient');
            $table->string('status', 40)->default('queued');
            $table->string('message_id')->nullable()->index();
            $table->string('headline', 160)->nullable();
            $table->text('body')->nullable();
            $table->string('cta', 120)->nullable();
            $table->string('provider_message_id')->nullable();
            $table->unsignedInteger('attempts')->default(0);
            $table->text('last_error')->nullable();
            $table->json('payload')->nullable();
            $table->json('response')->nullable();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('demo_channel_dispatches');
    }
};
