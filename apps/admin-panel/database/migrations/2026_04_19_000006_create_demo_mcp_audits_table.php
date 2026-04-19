<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('demo_mcp_audits', function (Blueprint $table): void {
            $table->id();
            $table->string('mode', 24)->index();
            $table->string('operation', 80)->index();
            $table->string('required_scope', 120)->nullable();
            $table->string('status', 40)->default('completed');
            $table->unsignedSmallInteger('http_status')->default(0);
            $table->boolean('ok')->default(false);
            $table->text('message')->nullable();
            $table->json('request_payload')->nullable();
            $table->json('response_payload')->nullable();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('demo_mcp_audits');
    }
};
