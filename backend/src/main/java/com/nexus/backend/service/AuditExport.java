package com.nexus.backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.nexus.backend.dto.PlatformReports.Event;

import java.io.BufferedWriter;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;

/** Writes the same field projection as the on-screen audit list. */
final class AuditExport {
    private static final ObjectMapper JSON = new ObjectMapper().disable(SerializationFeature.FLUSH_AFTER_WRITE_VALUE);

    private AuditExport() {}

    static void write(Iterator<Event> rows, String format, OutputStream output) throws IOException {
        if ("json".equals(format)) {
            try (var json = JSON.getFactory().createGenerator(output)) {
                json.writeStartArray();
                while (rows.hasNext()) {
                    json.writeObject(rows.next());
                }
                json.writeEndArray();
            }
            return;
        }
        var csv = new BufferedWriter(new OutputStreamWriter(output, StandardCharsets.UTF_8));
        csv.write("id,createdAt,action,actorUserId,actorEmail,companyId,companyName,entityType,entityId\r\n");
        while (rows.hasNext()) {
            Event row = rows.next();
            csv.write(String.join(",", cell(row.id()), cell(row.createdAt()), cell(row.action()), cell(row.actorUserId()),
                cell(row.actorEmail()), cell(row.companyId()), cell(row.companyName()), cell(row.entityType()),
                cell(row.entityId())));
            csv.write("\r\n");
        }
        csv.flush();
    }

    private static String cell(Object value) {
        if (value == null) return "";
        String text = value.toString();
        String trimmed = text.stripLeading();
        if (!trimmed.isEmpty() && "=+-@".indexOf(trimmed.charAt(0)) >= 0
                || !text.isEmpty() && "\r\n\t".indexOf(text.charAt(0)) >= 0) {
            text = "'" + text;
        }
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }
}
